import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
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

const catalogRepository = new CloudCatalogRepository();
const orderRepository = new OrderRepository(undefined, new CloudOrderService());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OnlineGate>
      <App onlineMode onAuthenticateAdmin={authenticateCloudAdmin}
        catalogRepository={catalogRepository} orderRepository={orderRepository} />
    </OnlineGate>
  </StrictMode>
);

retireOfflineApp();
