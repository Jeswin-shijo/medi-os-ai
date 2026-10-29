import { Suspense, lazy } from 'react';
import App from './App';

// Screens that run full screen without a staff sign-in, each with its own device
// key: the waiting-room display, the card check-in kiosk and the patient's own
// tracking page (its link code is the credential).
const QueueDisplayPage = lazy(() => import('./display/QueueDisplayPage'));
const KioskPage = lazy(() => import('./kiosk/KioskPage'));
const TrackPage = lazy(() => import('./track/TrackPage'));

const DEVICE_PAGES: Record<string, React.LazyExoticComponent<() => React.JSX.Element>> = {
  '/display': QueueDisplayPage,
  '/kiosk': KioskPage,
  '/track': TrackPage
};

export default function Root() {
  const Page = DEVICE_PAGES[window.location.pathname.replace(/\/+$/, '')];
  if (!Page) return <App />;
  return (
    <Suspense fallback={null}>
      <Page />
    </Suspense>
  );
}
