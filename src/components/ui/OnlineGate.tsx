import { useEffect, useState, type ReactNode } from 'react';
import { TA } from '../../i18n/ta';
import { Button } from './Button';

export function OnlineGate({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [started, setStarted] = useState(online);

  const updateConnection = () => {
    const connected = navigator.onLine;
    setOnline(connected);
    if (connected) setStarted(true);
  };

  useEffect(() => {
    updateConnection();
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    return () => {
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
    };
  }, []);

  return (
    <>
      {started ? <div hidden={!online}>{children}</div> : null}
      {online ? null : (
        <main className="app-main section-stack" aria-live="polite">
          <h1 className="page-title">{TA.cloud.networkTitle}</h1>
          <p>{TA.cloud.networkRequired}</p>
          <Button onClick={updateConnection}>{TA.home.retryStorage}</Button>
        </main>
      )}
    </>
  );
}
