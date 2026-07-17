import { useEffect, useState } from 'react';
import { Row, Col, Card, Statistic, List, Tag, Empty, Skeleton, Button } from 'antd';
import { useNavigate } from 'react-router-dom';
import { Image as ImageIcon, Video, CheckCircle2, Layers, Wand2 } from 'lucide-react';
import dayjs from 'dayjs';
import AppLayout from '../components/AppLayout';
import api, { resolveMediaUrl } from '../utils/api';

interface MediaRecord {
  _id: string;
  originalName: string;
  mediaType: 'image' | 'video';
  originalUrl: string;
  status: 'uploaded' | 'processing' | 'completed' | 'failed';
  createdAt: string;
}

interface StatsResponse {
  total: number;
  completed: number;
  images: number;
  videos: number;
  recent: MediaRecord[];
}

const STATUS_COLORS: Record<MediaRecord['status'], string> = {
  uploaded: 'blue',
  processing: 'gold',
  completed: 'green',
  failed: 'red',
};

const Dashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const { data } = await api.get<StatsResponse>('/media/stats');
        setStats(data);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  const cards = [
    { title: 'Total Uploads', value: stats?.total ?? 0, icon: <Layers size={20} /> },
    { title: 'Completed', value: stats?.completed ?? 0, icon: <CheckCircle2 size={20} /> },
    { title: 'Images', value: stats?.images ?? 0, icon: <ImageIcon size={20} /> },
    { title: 'Videos', value: stats?.videos ?? 0, icon: <Video size={20} /> },
  ];

  return (
    <AppLayout>
      <div className="dashboard-page">
        <Row gutter={[20, 20]}>
          {cards.map((card) => (
            <Col xs={24} sm={12} lg={6} key={card.title}>
              <Card className="stat-card" loading={loading}>
                <div className="stat-card-icon">{card.icon}</div>
                <Statistic title={card.title} value={card.value} />
              </Card>
            </Col>
          ))}
        </Row>

        <Row gutter={[20, 20]} className="dashboard-second-row">
          <Col xs={24} lg={16}>
            <Card
              title="Recent Activity"
              className="activity-card"
              extra={
                <Button type="link" onClick={() => navigate('/history')}>
                  View all
                </Button>
              }
            >
              {loading ? (
                <Skeleton active paragraph={{ rows: 4 }} />
              ) : stats && stats.recent.length > 0 ? (
                <List
                  itemLayout="horizontal"
                  dataSource={stats.recent}
                  renderItem={(item) => (
                    <List.Item>
                      <List.Item.Meta
                        avatar={
                          <img
                            className="activity-thumb"
                            src={resolveMediaUrl(item.originalUrl)}
                            alt={item.originalName}
                          />
                        }
                        title={item.originalName}
                        description={dayjs(item.createdAt).format('MMM D, YYYY h:mm A')}
                      />
                      <Tag color={STATUS_COLORS[item.status]}>{item.status}</Tag>
                    </List.Item>
                  )}
                />
              ) : (
                <Empty description="No activity yet" />
              )}
            </Card>
          </Col>

          <Col xs={24} lg={8}>
            <Card className="quick-action-card">
              <Wand2 size={28} />
              <h3>Remove a background</h3>
              <p>Upload a new image or video and start editing right away.</p>
              <Button type="primary" size="large" block onClick={() => navigate('/editor')}>
                Open Editor
              </Button>
            </Card>
          </Col>
        </Row>
      </div>
    </AppLayout>
  );
};

export default Dashboard;
