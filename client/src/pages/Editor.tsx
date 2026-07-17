import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  App,
  Button,
  Card,
  Col,
  ColorPicker,
  Row,
  Segmented,
  Slider,
  Upload,
  Tag,
  Tooltip,
  Space,
} from 'antd';
import {
  UploadOutlined,
  DownloadOutlined,
  ReloadOutlined,
  PlayCircleOutlined,
  PauseCircleOutlined,
  UndoOutlined,
  RedoOutlined,
} from '@ant-design/icons';
import { Pipette } from 'lucide-react';
import AppLayout from '../components/AppLayout';
import api, { resolveMediaUrl } from '../utils/api';
import {
  applyChromaKey,
  compositeBackground,
  DEFAULT_CHROMA_OPTIONS,
  BACKGROUND_TEMPLATES,
} from '../utils/chromaKey';
import type { BackgroundFill, ChromaKeyOptions } from '../utils/chromaKey';
import '../styles/editor.css';

const KEY_COLOR_PRESETS = ['#00ff00', '#00b140', '#0047ab', '#0f9d58'];

interface EditorSnapshot {
  options: ChromaKeyOptions;
  backgroundMode: BackgroundFill['mode'];
  backgroundColor: string;
  backgroundTemplateId: string;
  backgroundImage: HTMLImageElement | null;
}

const snapshotsEqual = (a: EditorSnapshot, b: EditorSnapshot) =>
  a.options.keyColor === b.options.keyColor &&
  a.options.threshold === b.options.threshold &&
  a.options.softness === b.options.softness &&
  a.options.spill === b.options.spill &&
  a.backgroundMode === b.backgroundMode &&
  a.backgroundColor === b.backgroundColor &&
  a.backgroundTemplateId === b.backgroundTemplateId &&
  a.backgroundImage === b.backgroundImage;

const hiddenStyle: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  opacity: 0,
  pointerEvents: 'none',
  overflow: 'hidden',
};

const pickSupportedMimeType = () => {
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? 'video/webm';
};

interface MediaRecordDto {
  _id: string;
  mediaType: 'image' | 'video';
  originalUrl: string;
  keyColor: string;
  threshold: number;
  softness: number;
}

const Editor = () => {
  const [searchParams] = useSearchParams();
  const { message } = App.useApp();

  const [file, setFile] = useState<File | null>(null);
  const [mediaId, setMediaId] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video' | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const [options, setOptions] = useState<ChromaKeyOptions>(DEFAULT_CHROMA_OPTIONS);
  const [picking, setPicking] = useState(false);

  const [backgroundMode, setBackgroundMode] = useState<BackgroundFill['mode']>('transparent');
  const [backgroundColor, setBackgroundColor] = useState('#ffffff');
  const [backgroundTemplateId, setBackgroundTemplateId] = useState(BACKGROUND_TEMPLATES[0].id);
  const [backgroundImage, setBackgroundImage] = useState<HTMLImageElement | null>(null);

  const backgroundFill: BackgroundFill = useMemo(() => {
    if (backgroundMode === 'color') return { mode: 'color', value: backgroundColor };
    if (backgroundMode === 'template') return { mode: 'template', value: backgroundTemplateId };
    if (backgroundMode === 'image' && backgroundImage) return { mode: 'image', value: backgroundImage };
    return { mode: 'transparent' };
  }, [backgroundMode, backgroundColor, backgroundTemplateId, backgroundImage]);

  // Undo/redo history for the editable settings (key color, threshold, softness,
  // spill, background choice). Kept in refs rather than state so pushing an
  // entry doesn't itself trigger extra renders — `canUndo`/`canRedo` state is
  // only for the buttons' disabled state, synced whenever the refs mutate
  // (refs themselves can't be read during render).
  const historyRef = useRef<EditorSnapshot[]>([
    {
      options: DEFAULT_CHROMA_OPTIONS,
      backgroundMode: 'transparent',
      backgroundColor: '#ffffff',
      backgroundTemplateId: BACKGROUND_TEMPLATES[0].id,
      backgroundImage: null,
    },
  ]);
  const historyIndexRef = useRef(0);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [commitSignal, setCommitSignal] = useState(0);

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyIndexRef.current > 0);
    setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
  }, []);

  // Bump this after any *completed* edit (slider release, color pick, background
  // change) — not on every intermediate value while dragging a slider, or undo
  // would need dozens of clicks to get back one meaningful change.
  const commit = useCallback(() => setCommitSignal((s) => s + 1), []);

  const applySnapshot = useCallback((snap: EditorSnapshot) => {
    setOptions(snap.options);
    setBackgroundMode(snap.backgroundMode);
    setBackgroundColor(snap.backgroundColor);
    setBackgroundTemplateId(snap.backgroundTemplateId);
    setBackgroundImage(snap.backgroundImage);
  }, []);

  const resetHistory = useCallback(
    (snap: EditorSnapshot) => {
      historyRef.current = [snap];
      historyIndexRef.current = 0;
      syncHistoryFlags();
    },
    [syncHistoryFlags]
  );

  const undo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    historyIndexRef.current -= 1;
    applySnapshot(historyRef.current[historyIndexRef.current]);
    syncHistoryFlags();
  }, [applySnapshot, syncHistoryFlags]);

  const redo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    historyIndexRef.current += 1;
    applySnapshot(historyRef.current[historyIndexRef.current]);
    syncHistoryFlags();
  }, [applySnapshot, syncHistoryFlags]);

  // Runs after a commit signal — reads the settled state (post-drag, post-click)
  // rather than the value mid-interaction, and only appends a new history entry
  // if the settings actually changed.
  useEffect(() => {
    if (commitSignal === 0) return;
    const snap: EditorSnapshot = { options, backgroundMode, backgroundColor, backgroundTemplateId, backgroundImage };
    const current = historyRef.current[historyIndexRef.current];
    if (current && snapshotsEqual(current, snap)) return;
    historyRef.current = [...historyRef.current.slice(0, historyIndexRef.current + 1), snap];
    historyIndexRef.current = historyRef.current.length - 1;
    syncHistoryFlags();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commitSignal]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isEditable) return;
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  const imgElRef = useRef<HTMLImageElement>(null);
  const videoElRef = useRef<HTMLVideoElement>(null);
  const frameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const matchedRatioRef = useRef(0);
  const [lowMatch, setLowMatch] = useState(false);
  const loadedMediaIdRef = useRef<string | null>(null);

  useEffect(() => {
    frameCanvasRef.current = document.createElement('canvas');
  }, []);

  useEffect(() => {
    const existingId = searchParams.get('mediaId');
    if (!existingId || loadedMediaIdRef.current === existingId) return;
    loadedMediaIdRef.current = existingId;
    const load = async () => {
      try {
        const { data } = await api.get<MediaRecordDto>(`/media/${existingId}`);
        setMediaId(data._id);
        setMediaType(data.mediaType);
        setSourceUrl(resolveMediaUrl(data.originalUrl));
        setNaturalSize(null);
        const loadedOptions: ChromaKeyOptions = {
          ...DEFAULT_CHROMA_OPTIONS,
          keyColor: data.keyColor,
          threshold: data.threshold,
          softness: data.softness,
        };
        setOptions(loadedOptions);
        resetHistory({ options: loadedOptions, backgroundMode, backgroundColor, backgroundTemplateId, backgroundImage });
      } catch {
        message.error('Failed to load media');
      }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, message]);

  useEffect(() => {
    if (!naturalSize) return;
    const frameCanvas = frameCanvasRef.current;
    const preview = previewCanvasRef.current;
    if (frameCanvas) {
      frameCanvas.width = naturalSize.width;
      frameCanvas.height = naturalSize.height;
    }
    if (preview) {
      preview.width = naturalSize.width;
      preview.height = naturalSize.height;
    }
  }, [naturalSize]);

  const renderFrame = useCallback(() => {
    const preview = previewCanvasRef.current;
    const frameCanvas = frameCanvasRef.current;
    if (!preview || !frameCanvas || !naturalSize) return;

    const source: CanvasImageSource | null =
      mediaType === 'image' ? imgElRef.current : mediaType === 'video' ? videoElRef.current : null;
    if (!source) return;

    const fctx = frameCanvas.getContext('2d');
    if (!fctx) return;
    fctx.drawImage(source, 0, 0, naturalSize.width, naturalSize.height);
    const imageData = fctx.getImageData(0, 0, naturalSize.width, naturalSize.height);
    const stats = applyChromaKey(imageData, options);
    matchedRatioRef.current = stats.matchedRatio;
    fctx.putImageData(imageData, 0, 0);

    const pctx = preview.getContext('2d');
    if (!pctx) return;
    pctx.clearRect(0, 0, naturalSize.width, naturalSize.height);
    compositeBackground(pctx, naturalSize.width, naturalSize.height, backgroundFill);
    pctx.drawImage(frameCanvas, 0, 0);
  }, [mediaType, naturalSize, options, backgroundFill]);

  useEffect(() => {
    if (!sourceUrl) return;
    const interval = setInterval(() => {
      setLowMatch(matchedRatioRef.current < 0.005);
    }, 400);
    return () => clearInterval(interval);
  }, [sourceUrl]);

  useEffect(() => {
    if (mediaType === 'image') {
      renderFrame();
      return;
    }
    if (mediaType !== 'video') return;

    let active = true;
    const loop = () => {
      if (!active) return;
      renderFrame();
      requestAnimationFrame(loop);
    };
    const handle = requestAnimationFrame(loop);
    return () => {
      active = false;
      cancelAnimationFrame(handle);
    };
  }, [mediaType, renderFrame]);

  const uploadSource = async (selected: File) => {
    const type = selected.type.startsWith('video') ? 'video' : 'image';
    setMediaType(type);
    setFile(selected);
    setSourceUrl(URL.createObjectURL(selected));
    setNaturalSize(null);
    setMediaId(null);
    setBackgroundMode('transparent');
    setBackgroundImage(null);
    setOptions(DEFAULT_CHROMA_OPTIONS);
    resetHistory({
      options: DEFAULT_CHROMA_OPTIONS,
      backgroundMode: 'transparent',
      backgroundColor,
      backgroundTemplateId,
      backgroundImage: null,
    });

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', selected);
      const { data } = await api.post<{ _id: string }>('/media', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMediaId(data._id);
    } catch {
      message.error('Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const backgroundValueString = () => {
    if (backgroundFill.mode === 'color' || backgroundFill.mode === 'template') {
      return backgroundFill.value;
    }
    if (backgroundFill.mode === 'image') return 'custom-image';
    return '';
  };

  const saveProcessed = async (blob: Blob, filename: string) => {
    if (!mediaId) return;
    try {
      const formData = new FormData();
      formData.append('file', blob, filename);
      formData.append('backgroundMode', backgroundFill.mode);
      formData.append('backgroundValue', backgroundValueString());
      formData.append('keyColor', options.keyColor);
      formData.append('threshold', String(options.threshold));
      formData.append('softness', String(options.softness));
      await api.post(`/media/${mediaId}/processed`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      message.success('Saved to your processing history');
    } catch {
      message.error('Processed locally, but failed to save to history');
    }
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const baseFilename = () => (file?.name ?? 'processed').replace(/\.[^.]+$/, '');

  const handleDownloadImage = () => {
    const preview = previewCanvasRef.current;
    if (!preview) return;
    setProcessing(true);
    preview.toBlob(async (blob) => {
      setProcessing(false);
      if (!blob) return;
      triggerDownload(blob, `${baseFilename()}.png`);
      await saveProcessed(blob, `${baseFilename()}.png`);
    }, 'image/png');
  };

  const handleDownloadVideo = async () => {
    const preview = previewCanvasRef.current;
    const video = videoElRef.current;
    if (!preview || !video) return;

    setProcessing(true);
    try {
      const stream = preview.captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType: pickSupportedMimeType() });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const finished = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      });

      video.currentTime = 0;
      recorder.start();
      await video.play();

      video.onended = () => {
        recorder.stop();
        video.pause();
      };

      const blob = await finished;
      triggerDownload(blob, `${baseFilename()}.webm`);
      await saveProcessed(blob, `${baseFilename()}.webm`);
    } catch {
      message.error('Video export failed in this browser.');
    } finally {
      setProcessing(false);
    }
  };

  const handleBgImageSelect = (selected: File) => {
    const img = new Image();
    img.onload = () => {
      setBackgroundImage(img);
      commit();
    };
    img.src = URL.createObjectURL(selected);
    return false;
  };

  const pickColorFromPoint = (clientX: number, clientY: number) => {
    const preview = previewCanvasRef.current;
    const source: CanvasImageSource | null =
      mediaType === 'image' ? imgElRef.current : mediaType === 'video' ? videoElRef.current : null;
    if (!preview || !source || !naturalSize) return;

    const rect = preview.getBoundingClientRect();
    const scaleX = naturalSize.width / rect.width;
    const scaleY = naturalSize.height / rect.height;
    const x = Math.min(naturalSize.width - 1, Math.max(0, Math.floor((clientX - rect.left) * scaleX)));
    const y = Math.min(naturalSize.height - 1, Math.max(0, Math.floor((clientY - rect.top) * scaleY)));

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = naturalSize.width;
    sampleCanvas.height = naturalSize.height;
    const sctx = sampleCanvas.getContext('2d');
    if (!sctx) return;
    sctx.drawImage(source, 0, 0, naturalSize.width, naturalSize.height);
    const pixel = sctx.getImageData(x, y, 1, 1).data;
    const hex = `#${[pixel[0], pixel[1], pixel[2]].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
    setOptions((prev) => ({ ...prev, keyColor: hex }));
    setPicking(false);
    commit();
  };

  const togglePlayback = () => {
    const video = videoElRef.current;
    if (!video) return;
    if (video.paused) {
      video.play();
    } else {
      video.pause();
    }
  };

  const resetOptions = () => {
    setOptions(DEFAULT_CHROMA_OPTIONS);
    setBackgroundMode('transparent');
    setBackgroundImage(null);
    setPicking(false);
    commit();
  };

  return (
    <AppLayout>
      <div className="editor-page">
        <Row gutter={[24, 24]}>
          <Col xs={24} lg={15}>
            <Card className="editor-preview-card" title="Live Preview">
              {sourceUrl ? (
                <div className="editor-canvas-wrap">
                  <canvas
                    ref={previewCanvasRef}
                    className={`editor-canvas ${picking ? 'picking' : ''}`}
                    onClick={(e) => {
                      if (picking) pickColorFromPoint(e.clientX, e.clientY);
                    }}
                  />
                  {mediaType === 'image' && (
                    <img
                      ref={imgElRef}
                      src={sourceUrl}
                      crossOrigin="anonymous"
                      style={hiddenStyle}
                      alt=""
                      onLoad={(e) => {
                        const el = e.currentTarget;
                        setNaturalSize({ width: el.naturalWidth, height: el.naturalHeight });
                      }}
                    />
                  )}
                  {mediaType === 'video' && (
                    <video
                      ref={videoElRef}
                      src={sourceUrl}
                      crossOrigin="anonymous"
                      muted
                      playsInline
                      style={hiddenStyle}
                      onLoadedMetadata={(e) => {
                        const el = e.currentTarget;
                        setNaturalSize({ width: el.videoWidth, height: el.videoHeight });
                      }}
                      onPlay={() => setIsPlaying(true)}
                      onPause={() => setIsPlaying(false)}
                    />
                  )}

                  {mediaType === 'video' && (
                    <div className="editor-video-controls">
                      <Button
                        shape="circle"
                        icon={isPlaying ? <PauseCircleOutlined /> : <PlayCircleOutlined />}
                        onClick={togglePlayback}
                      />
                    </div>
                  )}

                  {picking && <div className="editor-picking-banner">Click on the background in your image to set the key color</div>}
                </div>
              ) : (
                <Upload.Dragger
                  accept="image/*,video/*"
                  showUploadList={false}
                  beforeUpload={(f) => {
                    uploadSource(f);
                    return false;
                  }}
                  className="editor-dropzone"
                >
                  <p className="ant-upload-drag-icon">
                    <UploadOutlined />
                  </p>
                  <p className="ant-upload-text">Click or drag an image / video here</p>
                  <p className="ant-upload-hint">Supports JPG, PNG, WEBP, MP4, WEBM, MOV</p>
                  <p className="ant-upload-hint">
                    Best results: a photo or video filmed in front of a solid green or blue screen.
                  </p>
                </Upload.Dragger>
              )}
            </Card>
          </Col>

          <Col xs={24} lg={9}>
            <Card
              className="editor-controls-card"
              title="Chroma Key Settings"
              extra={
                <Space size={4}>
                  <Tooltip title="Undo (Ctrl+Z)">
                    <Button type="text" icon={<UndoOutlined />} disabled={!canUndo} onClick={undo} />
                  </Tooltip>
                  <Tooltip title="Redo (Ctrl+Shift+Z)">
                    <Button type="text" icon={<RedoOutlined />} disabled={!canRedo} onClick={redo} />
                  </Tooltip>
                  <Tooltip title="Reset to defaults">
                    <Button type="text" icon={<ReloadOutlined />} onClick={resetOptions} />
                  </Tooltip>
                </Space>
              }
            >
              <div className="control-group">
                <span className="control-label">Key color</span>
                <p className="control-hint">
                  Only pixels matching this color are removed — it must match your actual backdrop
                  (a solid green/blue screen). Photos without a flat, solid-color background won't
                  key out.
                </p>
                <Space size={8} wrap>
                  {KEY_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`color-swatch ${options.keyColor === preset ? 'active' : ''}`}
                      style={{ background: preset }}
                      onClick={() => {
                        setOptions((prev) => ({ ...prev, keyColor: preset }));
                        commit();
                      }}
                    />
                  ))}
                  <ColorPicker
                    value={options.keyColor}
                    onChangeComplete={(color) => {
                      setOptions((prev) => ({ ...prev, keyColor: color.toHexString() }));
                      commit();
                    }}
                  />
                  <Tooltip title="Click a pixel in your image to use its exact color as the key">
                    <Button
                      size="small"
                      type={picking ? 'primary' : 'default'}
                      icon={<Pipette size={14} />}
                      disabled={!sourceUrl || !naturalSize}
                      onClick={() => setPicking((p) => !p)}
                    >
                      {picking ? 'Click on image…' : 'Pick from image'}
                    </Button>
                  </Tooltip>
                </Space>
                {lowMatch && (
                  <Tag color="warning" className="key-nomatch-tag">
                    No match found — try “Pick from image”
                  </Tag>
                )}
              </div>

              <div className="control-group">
                <span className="control-label">Threshold ({options.threshold})</span>
                <p className="control-hint">Higher removes more shades of the key color; lower is stricter.</p>
                <Slider
                  min={5}
                  max={100}
                  value={options.threshold}
                  onChange={(value) => setOptions((prev) => ({ ...prev, threshold: value }))}
                  onChangeComplete={() => commit()}
                />
              </div>

              <div className="control-group">
                <span className="control-label">Edge softness ({options.softness})</span>
                <Slider
                  min={1}
                  max={60}
                  value={options.softness}
                  onChange={(value) => setOptions((prev) => ({ ...prev, softness: value }))}
                  onChangeComplete={() => commit()}
                />
              </div>

              <div className="control-group">
                <span className="control-label">Spill suppression ({options.spill}%)</span>
                <Slider
                  min={0}
                  max={100}
                  value={options.spill}
                  onChange={(value) => setOptions((prev) => ({ ...prev, spill: value }))}
                  onChangeComplete={() => commit()}
                />
              </div>

              <div className="control-group">
                <span className="control-label">Background</span>
                <Segmented
                  block
                  value={backgroundMode}
                  onChange={(value) => {
                    setBackgroundMode(value as BackgroundFill['mode']);
                    commit();
                  }}
                  options={[
                    { label: 'None', value: 'transparent' },
                    { label: 'Color', value: 'color' },
                    { label: 'Template', value: 'template' },
                    { label: 'Image', value: 'image' },
                  ]}
                />
              </div>

              {backgroundMode === 'color' && (
                <div className="control-group">
                  <ColorPicker
                    value={backgroundColor}
                    onChangeComplete={(color) => {
                      setBackgroundColor(color.toHexString());
                      commit();
                    }}
                  />
                </div>
              )}

              {backgroundMode === 'template' && (
                <div className="control-group template-grid">
                  {BACKGROUND_TEMPLATES.map((template) => (
                    <button
                      key={template.id}
                      type="button"
                      className={`template-swatch ${backgroundTemplateId === template.id ? 'active' : ''}`}
                      style={{ background: template.preview }}
                      onClick={() => {
                        setBackgroundTemplateId(template.id);
                        commit();
                      }}
                      title={template.name}
                    />
                  ))}
                </div>
              )}

              {backgroundMode === 'image' && (
                <div className="control-group">
                  <Upload
                    accept="image/*"
                    showUploadList={false}
                    beforeUpload={handleBgImageSelect}
                  >
                    <Button icon={<UploadOutlined />}>Choose background image</Button>
                  </Upload>
                  {backgroundImage && <Tag color="success" style={{ marginTop: 8 }}>Background image loaded</Tag>}
                </div>
              )}

              <div className="control-group editor-actions">
                {uploading && <Tag color="processing">Uploading…</Tag>}
                <Button
                  type="primary"
                  size="large"
                  block
                  icon={<DownloadOutlined />}
                  loading={processing}
                  disabled={!sourceUrl || !naturalSize}
                  onClick={mediaType === 'video' ? handleDownloadVideo : handleDownloadImage}
                >
                  {mediaType === 'video' ? 'Export & Download Video' : 'Download PNG'}
                </Button>
              </div>
            </Card>
          </Col>
        </Row>
      </div>
    </AppLayout>
  );
};

export default Editor;
