import type { FoodCategory } from '../models/category';
import type { FoodItem, FoodMealAssignment } from '../models/foodItem';

export function getFoodMealAssignments(item: FoodItem): FoodMealAssignment[] {
  return item.mealAssignments ?? [{ categoryId: item.categoryId, dishRole: item.dishRole ?? 'main' }];
}

export function foodItemsForMeals(items: FoodItem[], meals: FoodCategory[]): FoodItem[] {
  const visibleMealIds = new Set(meals.map((meal) => meal.id));
  return items.flatMap((item) => {
    if (!item.isAvailable) return [];
    const legacyId = item.mealAssignments ? item.legacyCategoryId : item.categoryId;
    return getFoodMealAssignments(item)
      .filter((assignment) => visibleMealIds.has(assignment.categoryId))
      .map((assignment) => ({
        ...item,
        ...assignment,
        id: assignment.categoryId === legacyId ? item.id : `${item.id}:${assignment.categoryId}`,
      }));
  });
}
