import type {
  CreateFoodCategoryInput,
  FoodCategory,
  UpdateFoodCategoryInput,
} from '../../models/category';
import type { EntityId } from '../../models/common';
import type { CreateFoodItemInput, DishRole, FoodItem, UpdateFoodItemInput } from '../../models/foodItem';

/**
 * Stage 2 Integration Contracts
 * -----------------------------
 * These interfaces define the clean boundaries for Stage 2 components so they can be
 * implemented independently without modifying Stage 1 pages, storage, or order flows.
 */

export interface FoodCategoryManagerProps {
  catalogVersion?: number;
  categories: FoodCategory[];
  onCreateCategory: (input: CreateFoodCategoryInput) => Promise<boolean>;
  onUpdateCategory: (input: UpdateFoodCategoryInput, expectedVersion?: number) => Promise<boolean>;
  onDeleteCategory: (categoryId: EntityId, expectedVersion?: number) => Promise<boolean>;
}

export interface FoodItemManagerProps {
  catalogVersion?: number;
  categories: FoodCategory[];
  items: FoodItem[];
  onCreateItem: (input: CreateFoodItemInput) => Promise<boolean>;
  onUpdateItem: (input: UpdateFoodItemInput, expectedVersion?: number) => Promise<boolean>;
  onDeleteItem: (itemId: EntityId, expectedVersion?: number) => Promise<boolean>;
}

export interface FoodListProps {
  categories: FoodCategory[];
  items: FoodItem[];
  activeCategoryId: EntityId | 'all';
  onSelectCategory: (categoryId: EntityId | 'all') => void;
  selectedFoodIds: EntityId[];
  onToggleFoodItem: (foodId: EntityId) => void;
  isSampleCatalog?: boolean;
}

export interface FoodChecklistProps {
  items: FoodItem[];
  selectedFoodIds: EntityId[];
  onToggleFoodItem: (foodId: EntityId) => void;
}

export interface GroupedSelectedFood {
  categoryId: EntityId;
  categoryNameTa: string;
  showDishGroups: boolean;
  mealSort: number;
  items: {
    id: EntityId;
    nameTa: string;
    dishRole?: DishRole;
    dishGroupNameTa?: string;
    dishGroupSort?: number;
    imageRef?: string;
    imageAssetId?: EntityId;
  }[];
}

export interface SelectedFoodSummaryProps {
  groups: GroupedSelectedFood[];
  usesSampleCatalog: boolean;
}
