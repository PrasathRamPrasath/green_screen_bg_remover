import { useState } from 'react';
import type { ReactNode } from 'react';
import { Layout, Menu, Avatar, Dropdown, Grid } from 'antd';
import type { MenuProps } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Wand2,
  History as HistoryIcon,
  LogOut,
  Menu as MenuIcon,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import '../styles/app.css';

const { Sider, Header, Content } = Layout;
const { useBreakpoint } = Grid;

const NAV_ITEMS = [
  { key: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
  { key: '/editor', label: 'Background Remover', icon: <Wand2 size={18} /> },
  { key: '/history', label: 'Processing History', icon: <HistoryIcon size={18} /> },
];

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/editor': 'Background Remover',
  '/history': 'Processing History',
};

const AppLayout = ({ children }: { children: ReactNode }) => {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const screens = useBreakpoint();

  const isMobile = !screens.md;

  const handleMenuClick: MenuProps['onClick'] = ({ key }) => {
    navigate(key);
  };

  const userMenu: MenuProps['items'] = [
    {
      key: 'logout',
      label: 'Log out',
      icon: <LogOut size={14} />,
      onClick: () => {
        logout();
        navigate('/login');
      },
    },
  ];

  const activeKey =
    NAV_ITEMS.find((item) => location.pathname.startsWith(item.key))?.key ?? '/dashboard';

  return (
    <Layout className="app-shell">
      <Sider
        className="app-sider"
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        trigger={null}
        width={230}
        collapsedWidth={isMobile ? 0 : 80}
        breakpoint="md"
      >
        <div className="app-logo">
          <span className="app-logo-mark">GS</span>
          {!collapsed && <span className="app-logo-text">GreenScreen</span>}
        </div>
        <Menu
          className="app-menu"
          theme="dark"
          mode="inline"
          selectedKeys={[activeKey]}
          items={NAV_ITEMS}
          onClick={handleMenuClick}
        />
      </Sider>
      <Layout>
        <Header className="app-header">
          <button
            type="button"
            className="app-header-trigger"
            onClick={() => setCollapsed((v) => !v)}
            aria-label="Toggle sidebar"
          >
            <MenuIcon size={20} />
          </button>
          <h1 className="app-header-title">{PAGE_TITLES[activeKey]}</h1>
          <div className="app-header-right">
            <Dropdown menu={{ items: userMenu }} placement="bottomRight" trigger={['click']}>
              <div className="app-user">
                <Avatar size={36} icon={<UserIcon size={18} />} className="app-avatar" />
                {!isMobile && <span className="app-user-name">{user?.name}</span>}
              </div>
            </Dropdown>
          </div>
        </Header>
        <Content className="app-content">{children}</Content>
      </Layout>
    </Layout>
  );
};

export default AppLayout;
