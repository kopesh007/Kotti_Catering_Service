import type { EntityId, Timestamped } from './common';
import type { DishRole } from './foodItem';

export type OrderStatus = 'draft' | 'saved';

export type OrderEditorStep = 'details' | 'service' | 'guests' | 'food';

export type OrderService =
  | { type: 'contract'; guestCount?: number }
  | { type: 'labour' };

export interface OrderCustomerDetails {
  service?: OrderService;
  customerName: string;
  phoneNumber: string;
  ceremonyType: string;
  eventDate: string; // YYYY-MM-DD
  eventLocation: string;
  additionalNotes: string;
}

export interface SelectedFoodSnapshot {
  foodId: EntityId;
  categoryId: EntityId;
  dishRole?: DishRole;
  dishGroupNameTa?: string;
  dishGroupSort?: number;
  showDishGroups?: boolean;
  mealSort?: number;
  foodNameTa: string;
  categoryNameTa: string;
  imageRef?: string;
  imageAssetId?: EntityId;
}

export interface CateringOrder extends Timestamped {
  id: EntityId;
  orderNumber: string;
  status: OrderStatus;
  customer: OrderCustomerDetails;
  selectedFoodIds: EntityId[];
  selectedFoodSnapshots: SelectedFoodSnapshot[];
  usesSampleCatalog: boolean;
  schemaVersion: number;
}

export interface OrderDraft {
  draftId?: EntityId;
  editingOrderUpdatedAt?: string;
  editingOrderId: EntityId | null;
  customer: OrderCustomerDetails;
  selectedFoodIds: EntityId[];
  updatedAt: string;
}

export type OrderValidationField =
  | 'customerName'
  | 'phoneNumber'
  | 'ceremonyType'
  | 'eventDate'
  | 'eventLocation'
  | 'additionalNotes';

export type OrderValidationErrors = Partial<Record<OrderValidationField, string>>;
