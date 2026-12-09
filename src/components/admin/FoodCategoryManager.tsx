import { useState, type FormEvent } from 'react';
import { TA } from '../../i18n/ta';
import { getMealEnglishName, type FoodCategory } from '../../models/category';
import type { EntityId } from '../../models/common';
import type { FoodCategoryManagerProps } from '../stage2/contracts';
import { Button } from '../ui/Button';
import { AlertBanner, Card, EmptyState, ModalConfirm, StatusBadge } from '../ui/Card';
import { TextField } from '../ui/FormFields';
import { Icon } from '../ui/Icon';

interface CategoryManagerExtendedProps extends FoodCategoryManagerProps {
  itemCountByCategory?: Record<EntityId, number>;
}

export function FoodCategoryManager({
  categories,
  itemCountByCategory = {},
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
}: CategoryManagerExtendedProps) {
  const [editingCategoryId, setEditingCategoryId] = useState<EntityId | null>(null);
  const [nameTa, setNameTa] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [descriptionTa, setDescriptionTa] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<FoodCategory | null>(null);

  const labels = TA.admin.categoryManager;

  const resetForm = () => {
    setEditingCategoryId(null);
    setNameTa('');
    setNameEn('');
    setDescriptionTa('');
    setIsActive(true);
    setFormError(null);
  };

  const startEdit = (cat: FoodCategory) => {
    setEditingCategoryId(cat.id);
    setNameTa(cat.nameTa);
    setNameEn(getMealEnglishName(cat) ?? '');
    setDescriptionTa(cat.descriptionTa ?? '');
    setIsActive(cat.isActive);
    setFormError(null);
    setStatusMessage(null);
    document.getElementById('admin-cat-name')?.focus();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = nameTa.trim();
    if (!trimmedName) {
      setFormError(labels.nameRequiredError);
      return;
    }

    if (!nameEn.trim()) {
      setFormError(TA.admin.catalog.englishNameRequired);
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      if (editingCategoryId) {
        if (!(await onUpdateCategory({
          id: editingCategoryId,
          nameTa: trimmedName,
          nameEn: nameEn.trim(),
          descriptionTa: descriptionTa.trim(),
          isActive,
        }))) return;
        setStatusMessage(labels.updatedToast);
      } else {
        if (!(await onCreateCategory({
          nameTa: trimmedName,
          nameEn: nameEn.trim(),
          descriptionTa: descriptionTa.trim() || undefined,
          isActive,
        }))) return;
        setStatusMessage(labels.createdToast);
      }
      resetForm();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (cat: FoodCategory) => {
    if (!(await onUpdateCategory({
      id: cat.id,
      isActive: !cat.isActive,
    }))) return;
    setStatusMessage(labels.updatedToast);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    if (!(await onDeleteCategory(pendingDelete.id))) return;
    if (editingCategoryId === pendingDelete.id) {
      resetForm();
    }
    setPendingDelete(null);
    setStatusMessage(labels.deletedToast);
  };

  const pendingDeleteItemsCount = pendingDelete ? itemCountByCategory[pendingDelete.id] ?? 0 : 0;

  return (
    <div className="admin-category-manager">
      {statusMessage ? <div className="admin-category-feedback"><AlertBanner tone="success">{statusMessage}</AlertBanner></div> : null}

      <Card className="section-stack admin-category-form">
        <div className="admin-section-heading">
          <span className="admin-category-icon"><Icon name={editingCategoryId ? 'edit' : 'plus'} size={20} /></span>
          <h3>{editingCategoryId ? labels.editTitle : labels.addTitle}</h3>
        </div>

        {formError ? <AlertBanner tone="error">{formError}</AlertBanner> : null}

        <form onSubmit={handleSubmit} className="section-stack" noValidate>
          <div className="form-grid form-grid-two">
            <TextField
              id="admin-cat-name"
              label={labels.nameLabel}
              icon="layers"
              required
              value={nameTa}
              onChange={(val) => {
                setNameTa(val);
                if (formError) setFormError(null);
              }}
              placeholder={labels.namePlaceholder}
            />

            <TextField
              id="admin-cat-name-en"
              label={TA.admin.catalog.englishNameLabel}
              required
              value={nameEn}
              onChange={(value) => { setNameEn(value); setFormError(null); }}
            />
          </div>

          <TextField
            id="admin-cat-desc"
            label={labels.descLabel}
            optional
            value={descriptionTa}
            onChange={setDescriptionTa}
            placeholder={labels.descPlaceholder}
          />

          <label className="admin-checkbox-row">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            <span>{labels.activeLabel}</span>
          </label>

          <div className="btn-row">
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              <Icon name={editingCategoryId ? 'check' : 'plus'} size={18} />
              <span>{editingCategoryId ? labels.saveButton : labels.addButton}</span>
            </Button>
            {editingCategoryId ? (
              <Button type="button" variant="outline" onClick={resetForm}>
                <span>{labels.cancelButton}</span>
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      <section className="admin-category-list section-stack">
        <div className="admin-section-heading">
          <h3>{labels.sectionTitle}</h3>
          <StatusBadge tone="info">{categories.length}</StatusBadge>
        </div>

      {categories.length === 0 ? (
        <EmptyState
          icon="layers"
          title={labels.emptyTitle}
          description={labels.emptyDesc}
        />
      ) : (
        <div className="order-list">
          {categories.map((cat) => {
            const count = itemCountByCategory[cat.id] ?? 0;
            return (
              <Card key={cat.id} className={`section-stack admin-category-card ${editingCategoryId === cat.id ? 'admin-category-editing' : ''}`}>
                <div className="admin-category-title">
                  <span className="admin-category-icon"><Icon name="utensils" size={19} /></span>
                  <div>
                    <h4>
                      {cat.nameTa}
                    </h4>
                    {cat.descriptionTa ? (
                      <p>
                        {cat.descriptionTa}
                      </p>
                    ) : null}
                  </div>

                  <div className="admin-category-meta">
                    <StatusBadge tone="info">
                      {count} {labels.itemsCountSuffix}
                    </StatusBadge>
                    <StatusBadge tone={cat.isActive ? 'success' : 'sample'}>
                      {cat.isActive ? labels.activeBadge : labels.hiddenBadge}
                    </StatusBadge>
                  </div>
                </div>

                <div className="btn-row">
                  <Button className="admin-edit-action" variant="outline" onClick={() => startEdit(cat)}>
                    <Icon name="edit" size={16} />
                    <span>{labels.editButton}</span>
                  </Button>
                  <Button className={cat.isActive ? "admin-hide-action" : "admin-show-action"} variant="outline" onClick={() => void handleToggleActive(cat)}>
                    <span>{cat.isActive ? labels.deactivateButton : labels.activateButton}</span>
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => setPendingDelete(cat)}
                    aria-label={`${labels.deleteButton} — ${cat.nameTa}`}
                  >
                    <Icon name="trash" size={16} />
                    <span>{labels.deleteButton}</span>
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      </section>

      <ModalConfirm
        open={Boolean(pendingDelete)}
        title={labels.confirmDeleteTitle}
        description={
          pendingDeleteItemsCount > 0
            ? `${labels.confirmDeleteBodyWithItemsPrefix} ${pendingDeleteItemsCount} ${labels.confirmDeleteBodyWithItemsSuffix}`
            : labels.confirmDeleteBodyEmpty
        }
        confirmLabel={labels.confirmDeleteYes}
        cancelLabel={labels.confirmDeleteNo}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />
    </div>
  );
}
