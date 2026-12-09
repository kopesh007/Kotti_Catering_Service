import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { buildReferenceOrderSheet } from '../../services/referenceOrderSheet';
import { resolveImageToDataUrl } from '../../services/orderExportService';
import { TA } from '../../i18n/ta';
import type { FoodCategory } from '../../models/category';
import { groupSelectedDishes } from '../../services/dishGroups';
import type { FoodItem } from '../../models/foodItem';
import type { CateringOrder } from '../../models/order';
import { groupOrderFoodByCategory } from '../../services/orderService';
import type { GroupedSelectedFood, SelectedFoodSummaryProps } from '../stage2/contracts';
import { Card, StatusBadge } from '../ui/Card';
import { FoodProductImage } from '../ui/FoodProductImage';
import { Icon } from '../ui/Icon';



function renderItemRow(item: GroupedSelectedFood['items'][number]) {
  return (
    <li key={item.id} className="menu-template-item-row">
      <div className="menu-template-item-left">
        <span className="menu-template-check" aria-hidden="true">
          <Icon name="check" size={12} />
        </span>
        <span className="menu-template-item-name">{item.nameTa}</span>
      </div>
      <span className="menu-template-item-thumb">
        <FoodProductImage
          imageRef={item.imageRef}
          imageAssetId={item.imageAssetId}
          alt={item.nameTa}
          size="sm"
        />
      </span>
    </li>
  );
}

export function SelectedFoodSummarySection({
  groups,
  usesSampleCatalog,
}: SelectedFoodSummaryProps) {
  const totalCount = groups.reduce((acc, g) => acc + g.items.length, 0);

  return (
    <Card className="section-stack">
      <div className="page-title-row">
        <h3 className="section-heading" style={{ marginBottom: 0 }}>
          {TA.summary.selectedFoodSectionTitle}
        </h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <StatusBadge tone="info" icon="utensils">
            {totalCount}
          </StatusBadge>
          {usesSampleCatalog ? (
            <StatusBadge tone="sample">{TA.app.sampleBadge}</StatusBadge>
          ) : null}
        </div>
      </div>

      {groups.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
          {TA.summary.noFoodSelectedInOrder}
        </p>
      ) : (
        <div className="menu-template-meals-grid">
          {groups.map((group) => {
            const directSnacks = !group.showDishGroups;
            const subGroups = directSnacks
              ? []
              : groupSelectedDishes(group.items);

            return (
              <section key={group.categoryId} className="menu-template-meal-card">
                <div className="menu-template-meal-pill">
                  <span className="menu-template-meal-icon" aria-hidden="true">
                    <Icon name="utensils" size={16} />
                  </span>
                  <span className="menu-template-meal-title">{group.categoryNameTa}</span>
                  <span className="menu-template-meal-count">{group.items.length}</span>
                </div>

                {directSnacks ? (
                  <ul className="menu-template-items-list">
                    {group.items.map(renderItemRow)}
                  </ul>
                ) : (
                  <div className="menu-template-subgroups">
                    {subGroups.map((sub) => (
                      <div key={sub.role} className="menu-template-subgroup">
                        <h4 className="menu-template-subpill">
                          <span className="menu-template-subicon" aria-hidden="true">
                            <Icon name={sub.icon} size={12} />
                          </span>
                          <span>{sub.title}</span>
                        </h4>
                        <ul className="menu-template-items-list">
                          {sub.items.map(renderItemRow)}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function OrderSummaryCard({
  order,
  categories,
  items,
}: {
  order: CateringOrder;
  categories: FoodCategory[];
  items: FoodItem[];
}) {
  const groups = useMemo(() => groupOrderFoodByCategory(order, categories, items), [order, categories, items]);
  const [imageOverrides, setImageOverrides] = useState<Record<string, string>>({});

  useEffect(() => {
    let current = true;
    const localImages = groups.flatMap((group) => group.items)
      .filter((item) => item.imageAssetId && !item.imageRef);
    if (!localImages.length) return;
    void Promise.all(localImages.map(async (item) =>
      [item.id, await resolveImageToDataUrl(undefined, item.imageAssetId)] as const,
    )).then((entries) => {
      if (current) setImageOverrides(Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => Boolean(entry[1]))));
    });
    return () => { current = false; };
  }, [groups]);

  const sheet = useMemo(() => buildReferenceOrderSheet(order, groups, imageOverrides), [order, groups, imageOverrides]);

  return (
    <div className="section-stack">
      <div className="reference-order-sheet"
        style={{ '--reference-order-ratio': sheet.width / sheet.height } as CSSProperties}
        dangerouslySetInnerHTML={{ __html: sheet.markup }}
      />
      <p className="subtle-caption no-print">{TA.summary.deviceOnlyNotice}</p>
    </div>
  );
}
