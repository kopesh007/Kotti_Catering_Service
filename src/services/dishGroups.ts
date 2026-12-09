import { TA } from '../i18n/ta.ts';
import type { DishGroup, FoodCategory } from '../models/category';

const legacyGroups = [
  { id: 'main', nameEn: 'Main Dishes', nameTa: 'முக்கிய உணவு', title: TA.foodSelector.mainDishesTitle, desc: TA.foodSelector.mainDishesDesc, icon: 'utensils' },
  { id: 'curry', nameEn: 'Curries & Chutneys', nameTa: 'குழம்பு & சட்னி வகைகள்', title: TA.foodSelector.curriesChutneysTitle, desc: TA.foodSelector.curriesChutneysDesc, icon: 'chefHat' },
  { id: 'side', nameEn: 'Side Dishes', nameTa: 'துணை உணவுகள்', title: TA.foodSelector.sideDishesTitle, desc: TA.foodSelector.sideDishesDesc, icon: 'sparkles' },
  { id: 'sweet', nameEn: 'Sweets & Drinks', nameTa: 'இனிப்பு & பானம்', title: TA.foodSelector.sweetsDrinksTitle, desc: TA.foodSelector.sweetsDrinksDesc, icon: 'sparkles' },
] as const;

export function getDishGroups(category?: FoodCategory): readonly DishGroup[] {
  if (!category?.dishGroups) return legacyGroups;
  return category.dishGroups.map((group) => {
    const legacy = legacyGroups.find((entry) => entry.id === group.id && entry.nameTa === group.nameTa);
    return { ...group, nameEn: group.nameEn?.trim() || legacy?.nameEn };
  });
}

export function showsDishGroups(category: FoodCategory) {
  return category.showDishGroups ?? (category.id !== 'cat_sample_snacks');
}

export function dishGroupLabel(id: string) {
  return legacyGroups.find((group) => group.id === id)?.nameTa ?? 'மற்ற உணவுகள்';
}

export function catalogGroupDisplay(group: { id: string; nameTa: string }) {
  const legacy = legacyGroups.find((entry) => entry.id === group.id && entry.nameTa === group.nameTa);
  return { role: group.id, title: legacy?.title ?? group.nameTa, desc: legacy?.desc };
}

export function groupSelectedDishes<T extends { dishRole?: string; dishGroupNameTa?: string; dishGroupSort?: number }>(items: T[]) {
  const groups = new Map<string, { role: string; title: string; icon: (typeof legacyGroups)[number]['icon']; sort: number; items: T[] }>();
  for (const item of items) {
    const role = item.dishRole ?? 'main';
    const title = item.dishGroupNameTa ?? dishGroupLabel(role);
    const key = JSON.stringify([role, title]);
    let group = groups.get(key);
    if (!group) {
      group = {
        role: key,
        title,
        icon: legacyGroups.find((entry) => entry.id === role)?.icon ?? 'utensils',
        sort: item.dishGroupSort ?? legacyGroups.findIndex((entry) => entry.id === role),
        items: [],
      };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  return [...groups.values()].sort((a, b) => a.sort - b.sort);
}
