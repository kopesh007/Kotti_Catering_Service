import type { EntityId, Timestamped } from './common';

export type DishRole = EntityId;

export interface FoodMealAssignment {
  categoryId: EntityId;
  dishRole: DishRole;
}

export interface FoodItem extends Timestamped {
  id: EntityId;
  categoryId: EntityId;
  dishRole?: DishRole;
  mealAssignments?: FoodMealAssignment[];
  legacyCategoryId?: EntityId;
  nameTa: string;
  descriptionTa?: string;
  imageAssetId?: EntityId;
  imageRef?: string;
  sortOrder: number;
  isAvailable: boolean;
  isSample: boolean;
}

export interface CreateFoodItemInput {
  photo?: File;
  categoryId?: EntityId;
  mealAssignments?: FoodMealAssignment[];
  dishRole?: DishRole;
  nameTa: string;
  descriptionTa?: string;
  imageAssetId?: EntityId;
  imageRef?: string;
  sortOrder?: number;
  isAvailable?: boolean;
}

export interface UpdateFoodItemInput {
  photo?: File;
  id: EntityId;
  mealAssignments?: FoodMealAssignment[];
  categoryId?: EntityId;
  dishRole?: DishRole;
  nameTa?: string;
  descriptionTa?: string;
  imageAssetId?: EntityId | null;
  imageRef?: string | null;
  sortOrder?: number;
  isAvailable?: boolean;
}
