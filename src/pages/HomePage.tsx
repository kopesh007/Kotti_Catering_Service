import { Button } from '../components/ui/Button';
import { EmptyState, StatusBadge } from '../components/ui/Card';
import { FoodProductImage } from '../components/ui/FoodProductImage';
import { Icon } from '../components/ui/Icon';
import { TA } from '../i18n/ta';
import { getMealEnglishName, type FoodCategory } from '../models/category';
import { CategoryLabel } from '../components/order/CategoryLabel';
import type { EntityId } from '../models/common';
import type { FoodItem } from '../models/foodItem';

interface HomePageProps {
  categories: FoodCategory[];
  items: FoodItem[];
  isSampleCatalog?: boolean;
  onStartNewOrderWithFoods: (foodIds?: EntityId[], initialCategoryId?: EntityId | 'all') => void;
}

export function HomePage({
  categories,
  items,
  isSampleCatalog = true,
  onStartNewOrderWithFoods,
}: HomePageProps) {
  return (
    <div className="customer-catalog section-stack page-enter">
      <section className="home-glass-hero customer-masthead">
        <div className="home-glass-hero-top">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 className="section-heading" style={{ marginBottom: 0 }}>
                {TA.home.categoriesSectionTitle}
              </h2>
              {isSampleCatalog ? <StatusBadge tone="sample">{TA.app.sampleBadge}</StatusBadge> : null}
            </div>
            <p className="home-glass-subtitle">{TA.home.detailsFirstNotice}</p>
          </div>

          <Button
            variant="secondary"
            size="sm"
            className="customer-gold-button"
            onClick={() => onStartNewOrderWithFoods([])}
          >
            <Icon name="plus" size={16} />
            <span>{TA.home.quickOrderCta}</span>
          </Button>
        </div>
      </section>

      {categories.length === 0 ? <EmptyState icon="utensils" title={TA.home.noMealsTitle} description={TA.home.noMealsBody} /> : (
      <section className="home-meal-grid" aria-label={TA.home.categoriesSectionTitle}>
        {categories.map((cat) => {
          const catItems = items.filter((i) => i.categoryId === cat.id);
          const firstItem = catItems[0];
          return (
            <button
              key={cat.id}
              type="button"
              className="home-glass-cat-card"
              onClick={() => onStartNewOrderWithFoods([], cat.id)}
            >
              <span className="home-glass-cat-thumb-wrap">
                <FoodProductImage
                  alt=""
                  imageRef={firstItem?.imageRef}
                  imageAssetId={firstItem?.imageAssetId}
                  className="customer-catalog-photo"
                />
              </span>
              <div className="home-glass-cat-body">
                <p className="layered-cat-title"><CategoryLabel tamil={cat.nameTa} english={getMealEnglishName(cat)} /></p>
                {cat.descriptionTa ? (
                  <p className="home-glass-cat-desc">{cat.descriptionTa}</p>
                ) : null}
                <div className="meal-category-meta">
                  <span className="meal-count-pill">
                    {catItems.length} {TA.home.categoryItemsSuffix}
                  </span>
                </div>
              </div>
              <span className="home-glass-cat-arrow" aria-hidden="true">
                ›
              </span>
            </button>
          );
        })}
      </section>
      )}
    </div>
  );
}
