import type { EntityId, Timestamped } from './common';

export interface DishGroup {
  id: EntityId;
  nameTa: string;
  nameEn?: string;
  imageRef?: string;
}

export interface FoodCategory extends Timestamped {
  id: EntityId;
  nameTa: string;
  nameEn?: string;
  descriptionTa?: string;
  coverImageId?: EntityId;
  coverImageRef?: string;
  dishGroups?: DishGroup[];
  showDishGroups?: boolean;
  sortOrder: number;
  isActive: boolean;
  isSample: boolean;
}

export interface CreateFoodCategoryInput {
  photo?: File;
  nameTa: string;
  nameEn?: string;
  descriptionTa?: string;
  coverImageId?: EntityId;
  coverImageRef?: string;
  dishGroups?: DishGroup[];
  showDishGroups?: boolean;
  sortOrder?: number;
  isActive?: boolean;
}

export interface UpdateFoodCategoryInput {
  photo?: File;
  photoGroupId?: EntityId;
  id: EntityId;
  nameTa?: string;
  nameEn?: string;
  descriptionTa?: string;
  coverImageId?: EntityId;
  coverImageRef?: string;
  dishGroups?: DishGroup[];
  showDishGroups?: boolean;
  sortOrder?: number;
  isActive?: boolean;
}

const defaultMealEnglishNames = new Map([
  ['காலை உணவு', 'Morning Breakfast'],
  ['மதிய உணவு', 'Afternoon Lunch'],
  ['மாலை சிற்றுண்டி', 'Evening Snacks'],
  ['இரவு உணவு', 'Night Dinner'],
]);

export function getMealEnglishName(category: FoodCategory): string | undefined {
  return category.nameEn?.trim() || defaultMealEnglishNames.get(category.nameTa.trim());
}
