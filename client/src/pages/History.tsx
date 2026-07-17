import { useEffect, useState } from 'react';
import { App, Table, Tag, Button, Popconfirm, Empty } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Download, Trash2, Pencil } from 'lucide-react';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import api, { resolveMediaUrl } from '../utils/api';

interface MediaRecord {
  _id: string;
  originalName: string;
  mediaType: 'image' | 'video';
  originalUrl: string;
  processedUrl: string;
  status: 'uploaded' | 'processing' | 'completed' | 'failed';
  createdAt: string;
}

const STATUS_COLORS: Record<MediaRecord['status'], string> = {
  uploaded: 'blue',
  processing: 'gold',
  completed: 'green',
  failed: 'red',
};

const History = () => {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [records, setRecords] = useState<MediaRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHistory = async () => {
      setLoading(true);
      try {
        const { data } = await api.get<MediaRecord[]>('/media');
        setRecords(data);
      } catch {
        message.error('Failed to load processing history');
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, [message]);

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/media/${id}`);
      message.success('Item deleted');
      setRecords((prev) => prev.filter((r) => r._id !== id));
    } catch {
      message.error('Failed to delete item');
    }
  };

  const columns: ColumnsType<MediaRecord> = [
    {
      title: 'Preview',
      dataIndex: 'originalUrl',
      key: 'preview',
      render: (url: string, record) =>
        record.mediaType === 'image' ? (
          <img className="history-thumb" src={resolveMediaUrl(url)} alt={record.originalName} />
        ) : (
          <video className="history-thumb" src={resolveMediaUrl(url)} muted />
        ),
    },
    {
      title: 'Name',
      dataIndex: 'originalName',
      key: 'originalName',
      ellipsis: true,
    },
    {
      title: 'Type',
      dataIndex: 'mediaType',
      key: 'mediaType',
      render: (type: string) => <Tag>{type.toUpperCase()}</Tag>,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (status: MediaRecord['status']) => <Tag color={STATUS_COLORS[status]}>{status}</Tag>,
    },
    {
      title: 'Date',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date: string) => dayjs(date).format('MMM D, YYYY h:mm A'),
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_, record) => (
        <div className="history-actions">
          <Button
            type="text"
            icon={<Pencil size={16} />}
            onClick={() => navigate(`/editor?mediaId=${record._id}`)}
          />
          {record.processedUrl && (
            <Button
              type="text"
              icon={<Download size={16} />}
              href={resolveMediaUrl(record.processedUrl)}
              download
              target="_blank"
            />
          )}
          <Popconfirm
            title="Delete this item?"
            description="This cannot be undone."
            onConfirm={() => handleDelete(record._id)}
            okText="Delete"
            okButtonProps={{ danger: true }}
          >
            <Button type="text" danger icon={<Trash2 size={16} />} />
          </Popconfirm>
        </div>
      ),
    },
  ];

  return (
    <AppLayout>
      <div className="history-page">
        <Table
          rowKey="_id"
          columns={columns}
          dataSource={records}
          loading={loading}
          locale={{ emptyText: <Empty description="No uploads yet" /> }}
          scroll={{ x: 720 }}
          pagination={{ pageSize: 8 }}
        />
      </div>
    </AppLayout>
  );
};

export default History;
