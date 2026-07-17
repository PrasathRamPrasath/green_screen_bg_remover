import { Button } from 'antd';
import { Link, useNavigate } from 'react-router-dom';
import { Clapperboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Navbar = () => {
  const { token } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="public-navbar">
      <Link to="/" className="public-navbar-brand">
        <Clapperboard size={22} />
        <span>GreenScreen Studio</span>
      </Link>
      <nav className="public-navbar-actions">
        {token ? (
          <Button type="primary" onClick={() => navigate('/dashboard')}>
            Go to Dashboard
          </Button>
        ) : (
          <>
            <Button type="text" onClick={() => navigate('/login')}>
              Log in
            </Button>
            <Button type="primary" onClick={() => navigate('/register')}>
              Get Started
            </Button>
          </>
        )}
      </nav>
    </header>
  );
};

export default Navbar;
