import { Button, Row, Col, Card } from 'antd';
import { useNavigate } from 'react-router-dom';
import { Scissors, ImagePlus, Video, Palette, Download, History } from 'lucide-react';
import Navbar from '../components/Navbar';
import '../styles/landing.css';

const FEATURES = [
  {
    icon: <Scissors size={22} />,
    title: 'Automatic Green Screen Detection',
    description: 'Chroma-key detection isolates your subject from any green (or custom color) backdrop in real time.',
  },
  {
    icon: <ImagePlus size={22} />,
    title: 'Image & Video Support',
    description: 'Upload photos or video clips and process them right in your browser — no plugins required.',
  },
  {
    icon: <Palette size={22} />,
    title: 'Background Replacement',
    description: 'Swap in a solid color, your own image, or one of our curated background templates.',
  },
  {
    icon: <Video size={22} />,
    title: 'Live Preview',
    description: 'Fine-tune threshold and softness with an instant, side-by-side preview before you export.',
  },
  {
    icon: <Download size={22} />,
    title: 'One-Click Download',
    description: 'Export a transparent PNG or a fully composited image/video ready to share.',
  },
  {
    icon: <History size={22} />,
    title: 'Processing History',
    description: 'Every upload is saved to your dashboard so you can revisit or re-download past work.',
  },
];

const Landing = () => {
  const navigate = useNavigate();

  return (
    <div className="landing-page">
      <Navbar />

      <section className="landing-hero">
        <div className="landing-hero-content">
          <span className="landing-eyebrow">Chroma Key, Reinvented for the Browser</span>
          <h1>Remove green screen backgrounds in seconds</h1>
          <p>
            Upload an image or video, let GreenScreen Studio detect and remove the backdrop, then drop in a new
            background — all without installing editing software.
          </p>
          <div className="landing-hero-actions">
            <Button type="primary" size="large" onClick={() => navigate('/register')}>
              Start for free
            </Button>
            <Button size="large" onClick={() => navigate('/login')}>
              I already have an account
            </Button>
          </div>
        </div>
        <div className="landing-hero-visual" aria-hidden="true">
          <div className="landing-visual-frame">
            <div className="landing-visual-subject" />
          </div>
        </div>
      </section>

      <section className="landing-features">
        <Row gutter={[24, 24]}>
          {FEATURES.map((feature) => (
            <Col xs={24} sm={12} lg={8} key={feature.title}>
              <Card className="landing-feature-card" variant="borderless">
                <div className="landing-feature-icon">{feature.icon}</div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </Card>
            </Col>
          ))}
        </Row>
      </section>

      <section className="landing-cta">
        <h2>Ready to create professional visuals?</h2>
        <p>Join now and process your first clip in under a minute.</p>
        <Button type="primary" size="large" onClick={() => navigate('/register')}>
          Create your free account
        </Button>
      </section>

      <footer className="landing-footer">
        <span>© {new Date().getFullYear()} GreenScreen Studio</span>
      </footer>
    </div>
  );
};

export default Landing;
