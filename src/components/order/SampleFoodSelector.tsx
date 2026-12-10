import { useState } from 'react';
import { catalogGroupDisplay, getDishGroups, showsDishGroups } from '../../services/dishGroups';
import { TA } from '../../i18n/ta';
import { getMealEnglishName, type FoodCategory } from '../../models/category';
import { CategoryLabel } from './CategoryLabel';
import type { DishRole, FoodItem } from '../../models/foodItem';
import type { FoodListProps } from '../stage2/contracts';
import { Button } from '../ui/Button';
import { Card, EmptyState, StatusBadge } from '../ui/Card';
import { FoodProductImage } from '../ui/FoodProductImage';
import { Icon } from '../ui/Icon';

interface SampleFoodSelectorProps extends FoodListProps {
  onClearSelection: () => void;
  activeDishRole?: DishRole | null;
  focusedView?: boolean;
  onSelectDishRole?: (role: DishRole | null) => void;
}

const mealPickerOrder = [
  ['மாலை சிற்றுண்டி', 'evening snack', 'evening snacks'],
  ['இரவு உணவு', 'night dinner'],
  ['காலை உணவு', 'morning breakfast'],
  ['மதிய உணவு', 'afternoon lunch'],
];

function mealPickerRank(category: FoodCategory) {
  const tamil = category.nameTa.trim();
  const english = getMealEnglishName(category)?.toLowerCase() ?? '';
  const rank = mealPickerOrder.findIndex((names) => names.includes(tamil) || names.includes(english));
  return rank === -1 ? mealPickerOrder.length : rank;
}

export function SampleFoodSelector({
  categories,
  items,
  activeCategoryId,
  onSelectCategory,
  selectedFoodIds,
  onToggleFoodItem,
  onClearSelection,
  activeDishRole: controlledDishRole,
  onSelectDishRole,
  isSampleCatalog = true,
  focusedView = false,
}: SampleFoodSelectorProps) {
  const [internalDishRole, setInternalDishRole] = useState<DishRole | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  const activeDishRole =
    controlledDishRole !== undefined ? controlledDishRole : internalDishRole;

  const updateDishRole = (role: DishRole | null) => {
    setInternalDishRole(role);
    onSelectDishRole?.(role);
  };

  const selectedSet = new Set(selectedFoodIds);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const activeCategory =
    activeCategoryId === 'all'
      ? null
      : categories.find((cat) => cat.id === activeCategoryId) ?? null;

  const handleOpenMeal = (categoryId: string) => {
    updateDishRole(null);
    setSearchQuery('');
    onSelectCategory(categoryId);
  };

  const handleOpenSubCategory = (role: DishRole) => {
    closeSearch();
    updateDishRole(role);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery('');
  };

  const backToMeals = () => {
    closeSearch();
    updateDishRole(null);
    onSelectCategory('all');
  };

  const backToGroups = () => {
    closeSearch();
    updateDishRole(null);
  };

  const renderMealSwitcher = () => (
    <div className="cat-pill-strip" role="tablist" aria-label={TA.foodSelector.mealPickerTitle}>
      {categories.map((cat) => {
        const isActive = activeCategory?.id === cat.id;
        const catCount = items.filter(
          (i) => i.categoryId === cat.id && selectedSet.has(i.id)
        ).length;
        return (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`cat-pill ${isActive ? 'cat-pill-active' : ''}`}
            onClick={() => handleOpenMeal(cat.id)}
          >
            <span><CategoryLabel tamil={cat.nameTa} english={getMealEnglishName(cat)} /></span>
            {catCount > 0 ? <span className="meal-tab-count">{catCount}</span> : null}
          </button>
        );
      })}
    </div>
  );

  // ==================== LEVEL 1: Outer Meal Category Picker ====================
  if (!activeCategory) {
    const pickerCategories = focusedView
      ? [...categories].sort((a, b) => mealPickerRank(a) - mealPickerRank(b))
      : categories;
    return (
      <Card className="section-stack glass-detail-card customer-selector">
        <div className="page-title-row">
          <div>
            <h2 className="section-heading" style={{ marginBottom: 0 }} data-order-stage-heading tabIndex={-1}>
              {TA.foodSelector.mealPickerTitle}
            </h2>
            <p
              style={{
                margin: '4px 0 0',
                fontSize: 'var(--font-size-xs)',
                color: 'var(--color-text-muted)',
              }}
            >
              {TA.foodSelector.mealPickerSubtitle}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {isSampleCatalog ? (
              <StatusBadge tone="sample">{TA.app.sampleBadge}</StatusBadge>
            ) : null}
            {selectedFoodIds.length > 0 ? (
              <Button variant="outline" size="sm" onClick={onClearSelection}>
                {TA.foodSelector.clearSelection}
              </Button>
            ) : null}
          </div>
        </div>

        {categories.length === 0 ? <EmptyState icon="utensils" title={TA.home.noMealsTitle} description={TA.home.noMealsBody} /> : null}
        <div className="meal-picker-grid">
          {pickerCategories.map((cat) => {
            const mealItems = items.filter((item) => item.categoryId === cat.id);
            const selectedCount = mealItems.filter((item) => selectedSet.has(item.id)).length;
            const thumbItem = mealItems[0];

            return (
              <button
                key={cat.id}
                type="button"
                className={`meal-category-card ${selectedCount > 0 ? 'meal-category-card-active' : ''}`}
                onClick={() => handleOpenMeal(cat.id)}
              >
                <FoodProductImage
                  imageRef={cat.coverImageRef ?? thumbItem?.imageRef}
                  imageAssetId={cat.coverImageId ?? thumbItem?.imageAssetId}
                  alt=""
                  size="md"
                />
                <div className="meal-category-info">
                  <h3 className="meal-category-title"><CategoryLabel tamil={cat.nameTa} english={getMealEnglishName(cat)} /></h3>
                  {cat.descriptionTa ? (
                    <p className="meal-category-desc">{cat.descriptionTa}</p>
                  ) : null}
                  <div className="meal-category-meta">
                    <span className="meal-count-pill">
                      {mealItems.length} {TA.home.categoryItemsSuffix}
                    </span>
                    {selectedCount > 0 ? (
                      <span className="meal-selected-pill">
                        <Icon name="check" size={13} />
                        <span>
                          {selectedCount} {TA.foodSelector.selectedInMealSuffix}
                        </span>
                      </span>
                    ) : null}
                  </div>
                </div>
                <span className="meal-category-arrow" aria-hidden="true">
                  ›
                </span>
              </button>
            );
          })}
        </div>
      </Card>
    );
  }

  const mealItems = items.filter((item) => item.categoryId === activeCategory.id);
  const isDirectSnacksCategory =
    !showsDishGroups(activeCategory);
  const availableSections = getDishGroups(activeCategory).map((sec) => ({
    ...catalogGroupDisplay(sec),
    nameTa: sec.nameTa,
    nameEn: sec.nameEn,
    imageRef: sec.imageRef,
    items: mealItems.filter((item) => (item.dishRole ?? 'main') === sec.id),
  })).filter((sec) => sec.items.length > 0);

  // ==================== LEVEL 2: Sub-Category Picker (Main, Curries & Chutneys, Side) ====================
  if (!activeDishRole && !isDirectSnacksCategory) {
    return (
      <Card className="section-stack glass-detail-card customer-selector">
        <div className="page-title-row">
          {focusedView ? (
            <Button variant="outline" size="sm" onClick={backToMeals}>
              <Icon name="arrowLeft" size={17} />
              <span>{TA.foodSelector.backToMealsButton}</span>
            </Button>
          ) : null}
          <div>
            <h2 className="section-heading" style={{ marginBottom: 0 }} data-order-stage-heading tabIndex={-1}>
              <CategoryLabel tamil={activeCategory.nameTa} english={getMealEnglishName(activeCategory)} />
            </h2>
            <p
              style={{
                margin: '2px 0 0',
                fontSize: 'var(--font-size-xs)',
                color: 'var(--color-text-muted)',
              }}
            >
              {TA.foodSelector.subCategoryPickerSubtitle}
            </p>
          </div>

          {!focusedView && selectedFoodIds.length > 0 ? (
            <Button variant="outline" onClick={onClearSelection}>
              {TA.foodSelector.clearSelection}
            </Button>
          ) : null}
        </div>

        {focusedView ? null : renderMealSwitcher()}

        {availableSections.length === 0 ? <p className="customer-selector-empty">{TA.foodSelector.emptyCategory}</p> : null}
        <div className="meal-picker-grid">
          {availableSections.map((sec) => {
            const selectedCount = sec.items.filter((item) => selectedSet.has(item.id)).length;
            const thumbItem = sec.items[0];
            return (
              <button
                key={sec.role}
                type="button"
                className={`meal-category-card ${selectedCount > 0 ? 'meal-category-card-active' : ''}`}
                onClick={() => handleOpenSubCategory(sec.role)}
              >
                <FoodProductImage
                  imageRef={sec.imageRef ?? thumbItem?.imageRef}
                  imageAssetId={thumbItem?.imageAssetId}
                  alt=""
                  size="md"
                />
                <div className="meal-category-info">
                  <h3 className="meal-category-title"><CategoryLabel tamil={sec.nameTa} english={sec.nameEn} /></h3>
                  {focusedView || !sec.desc ? null : <p className="meal-category-desc">{sec.desc}</p>}
                  <div className="meal-category-meta">
                    <span className="meal-count-pill">
                      {sec.items.length} {TA.home.categoryItemsSuffix}
                    </span>
                    {selectedCount > 0 ? (
                      <span className="meal-selected-pill">
                        <Icon name="check" size={13} />
                        <span>
                          {selectedCount} {TA.foodSelector.selectedInMealSuffix}
                        </span>
                      </span>
                    ) : null}
                  </div>
                </div>
                <span className="meal-category-arrow" aria-hidden="true">
                  ›
                </span>
              </button>
            );
          })}
        </div>
      </Card>
    );
  }

  // ==================== LEVEL 3: Food Items in Chosen Meal (+ Sub-Category) ====================
  const activeSection = isDirectSnacksCategory
    ? null
    : availableSections.find((sec) => sec.role === activeDishRole) ?? availableSections[0] ?? null;
  const sectionItems = isDirectSnacksCategory
    ? mealItems
    : activeSection
      ? activeSection.items
      : [];
  const filteredItems = normalizedQuery
    ? sectionItems.filter(
        (item) =>
          item.nameTa.toLowerCase().includes(normalizedQuery) ||
          (item.descriptionTa ?? '').toLowerCase().includes(normalizedQuery)
      )
    : sectionItems;

  const renderFoodCard = (item: FoodItem) => {
    const isSelected = selectedSet.has(item.id);
    return (
      <button
        key={item.id}
        type="button"
        role="checkbox"
        aria-checked={isSelected}
        aria-label={item.nameTa}
        className={`food-card-btn ${isSelected ? 'food-card-btn-selected' : ''}`}
        onClick={() => onToggleFoodItem(item.id)}
      >
        <span
          className={`food-card-badge ${isSelected ? 'food-card-badge-selected' : ''}`}
          aria-hidden="true"
        >
          <Icon name={isSelected ? 'check' : 'plus'} size={15} />
        </span>

        <FoodProductImage
          imageRef={item.imageRef}
          imageAssetId={item.imageAssetId}
          alt={item.nameTa}
          size="lg"
        />

        <p className="food-card-name">{item.nameTa}</p>
      </button>
    );
  };

  const renderSearch = () => (
      <div className="search-box">
        <span className="search-box-icon" aria-hidden="true">
          <Icon name="search" size={18} />
        </span>
        <input
          id={focusedView ? "customer-dish-search" : undefined}
          autoFocus={focusedView}
          type="search"
          className="search-input"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={TA.foodSelector.searchPlaceholder}
          aria-label={TA.foodSelector.searchAriaLabel}
        />
      </div>
  );
  const renderDishes = () => (
    <>{filteredItems.length === 0 ? (
        <div className="customer-selector-empty">
          <p>{normalizedQuery ? TA.foodSelector.noSearchMatches : TA.foodSelector.emptyCategory}</p>
          {normalizedQuery ? (
            <Button variant="outline" size="sm" onClick={() => setSearchQuery('')}>{TA.foodSelector.clearSearch}</Button>
          ) : null}
        </div>
      ) : (
        <div className="food-grid">{filteredItems.map(renderFoodCard)}</div>
      )}</>
  );

  if (focusedView) {
    const backLabel = isDirectSnacksCategory ? TA.foodSelector.backToMealsButton : TA.foodSelector.backToDishGroups;
    return (
      <section className="customer-dish-list customer-dish-focus section-stack">
        <div className="customer-dish-toolbar">
          <Button variant="outline" onClick={isDirectSnacksCategory ? backToMeals : backToGroups}
            aria-label={backLabel} title={backLabel}>
            <Icon name="arrowLeft" size={20} />
          </Button>
          <div className="customer-dish-context">
            {activeSection ? <p><CategoryLabel tamil={activeCategory.nameTa} english={getMealEnglishName(activeCategory)} /></p> : null}
            <h2 data-order-stage-heading tabIndex={-1}>
              {activeSection
                ? <CategoryLabel tamil={activeSection.nameTa} english={activeSection.nameEn} />
                : <CategoryLabel tamil={activeCategory.nameTa} english={getMealEnglishName(activeCategory)} />}
            </h2>
          </div>
          <Button variant="outline" onClick={searchOpen ? closeSearch : () => setSearchOpen(true)}
            aria-label={searchOpen ? TA.foodSelector.closeSearch : TA.foodSelector.searchAriaLabel}
            title={searchOpen ? TA.foodSelector.closeSearch : TA.foodSelector.searchAriaLabel}
            aria-expanded={searchOpen} aria-controls={searchOpen ? 'customer-dish-search' : undefined}>
            <Icon name={searchOpen ? 'close' : 'search'} size={20} />
          </Button>
        </div>
        {searchOpen ? renderSearch() : null}
        {renderDishes()}
      </section>
    );
  }

  return (
    <Card className="section-stack glass-detail-card customer-selector customer-dish-list">
      <div className="page-title-row customer-dish-heading">
        <div className="customer-dish-heading-main">
          {!isDirectSnacksCategory ? (
            <Button variant="outline" size="sm" className="customer-dish-back" onClick={() => updateDishRole(null)}
              aria-label={`${TA.foodSelector.backToSubCategoriesPrefix}${activeCategory.nameTa} ${TA.foodSelector.backToSubCategoriesSuffix}`}>
              <Icon name="arrowLeft" size={18} />
              <span>
                {TA.foodSelector.backToSubCategoriesPrefix}
                {activeCategory.nameTa} {TA.foodSelector.backToSubCategoriesSuffix}
              </span>
            </Button>
          ) : null}
          <h2 className="section-heading" style={{ marginBottom: 0 }} data-order-stage-heading tabIndex={-1}>
            <CategoryLabel tamil={activeCategory.nameTa} english={getMealEnglishName(activeCategory)} />{activeSection ? (
              <span className="customer-dish-section-title"> — <CategoryLabel tamil={activeSection.nameTa} english={activeSection.nameEn} /></span>
            ) : null}
          </h2>
        </div>

        {selectedFoodIds.length > 0 ? (
          <Button variant="outline" size="sm" className="customer-dish-clear" onClick={onClearSelection}
            aria-label={TA.foodSelector.clearSelection} title={TA.foodSelector.clearSelection}>
            <Icon name="trash" size={18} />
            <span>{TA.foodSelector.clearSelection}</span>
          </Button>
        ) : null}
      </div>

      {renderMealSwitcher()}

      {/* Sub-Category Switcher Pills within active meal (hidden for Evening Snacks) */}
      {!isDirectSnacksCategory ? (
        <div className="chip-row chip-row-scroll" role="group" aria-label={activeCategory.nameTa}>
          {availableSections.map((sec) => {
            const isRoleActive = sec.role === activeSection?.role;
            const secSelected = sec.items.filter((i) => selectedSet.has(i.id)).length;
            return (
              <button
                key={sec.role}
                type="button"
                aria-pressed={isRoleActive}
                className={`suggestion-chip ${isRoleActive ? 'suggestion-chip-active' : ''}`}
                onClick={() => handleOpenSubCategory(sec.role)}
              >
                <span><CategoryLabel tamil={sec.nameTa} english={sec.nameEn} /></span>
                {secSelected > 0 ? <span className="meal-tab-count">{secSelected}</span> : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {renderSearch()}

      {renderDishes()}
    </Card>
  );
}
