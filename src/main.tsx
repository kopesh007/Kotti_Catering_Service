import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { MemoryDbDriver } from './db/memoryDbDriver';
import { DraftRepository } from './storage/draftRepository';
import { MediaRepository } from './storage/mediaRepository';
import { authenticateCloudAdmin } from './services/cloudApi';
import { CloudCatalogRepository } from './storage/cloudCatalogRepository';
import { CloudOrderService } from './storage/cloudOrderService';
import { OrderRepository } from './storage/orderRepository';
import { OnlineGate } from './components/ui/OnlineGate';
import { retireOfflineApp } from './services/offline';
import './styles/tokens.css';
import './styles/global.css';
import './styles/components.css';
import './styles/admin.css';
import './styles/customer.css';
import './styles/customer-themes.css';

// Keep working data in this tab. The catalog, submitted orders, and uploaded
// photos are managed by the cloud services.
const tabDb = new MemoryDbDriver();
const catalogRepository = new CloudCatalogRepository(tabDb);
const orderRepository = new OrderRepository(tabDb, new CloudOrderService(tabDb, { rememberInSession: true }));
const draftRepository = new DraftRepository(tabDb);
const mediaRepository = new MediaRepository(tabDb);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OnlineGate>
      <App onlineMode onAuthenticateAdmin={authenticateCloudAdmin}
        catalogRepository={catalogRepository} orderRepository={orderRepository}
        draftRepository={draftRepository} mediaRepository={mediaRepository} />
    </OnlineGate>
  </StrictMode>
);

retireOfflineApp();
