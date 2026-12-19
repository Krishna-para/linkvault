import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import Logo from '../ui/Logo';
import ThemeToggle from '../ui/ThemeToggle';
import { useAuth } from '../../context/AuthContext';

/** Top bar for pages anyone can open (Explore, shared collections). */
export default function PublicHeader({ showExplore = true }) {
  const { user } = useAuth();
  return (
    <header className="sticky top-0 z-20 border-b border-line/60 bg-canvas/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-5">
        <Link to={user ? '/app' : '/'} aria-label="LinkVault home" className="mr-auto"><Logo /></Link>
        {showExplore && (
          <Link to="/explore" className="btn btn-quiet btn-sm hidden sm:inline-flex"><Compass className="size-4" /> Explore</Link>
        )}
        <ThemeToggle />
        {user ? (
          <Link to="/app" className="btn btn-primary btn-sm">My vault</Link>
        ) : (
          <>
            <Link to="/login" className="btn btn-quiet btn-sm">Log in</Link>
            <Link to="/signup" className="btn btn-primary btn-sm">Sign up free</Link>
          </>
        )}
      </div>
    </header>
  );
}
