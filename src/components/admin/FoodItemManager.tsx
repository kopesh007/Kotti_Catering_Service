import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { getFoodMealAssignments } from '../../services/mealAssignments';
import { getDishGroups, showsDishGroups } from '../../services/dishGroups';
import { CATALOG_PHOTO_ACCEPT } from '../../services/catalogPhoto';
import { TA } from '../../i18n/ta';
import type { EntityId } from '../../models/common';
import type { FoodMealAssignment, FoodItem } from '../../models/foodItem';
import { defaultMediaRepository, type MediaRepository } from '../../storage/mediaRepository';
import type { FoodItemManagerProps } from '../stage2/contracts';
import { Button } from '../ui/Button';
import { AlertBanner, Card, EmptyState, ModalConfirm, StatusBadge } from '../ui/Card';
import { FoodProductImage } from '../ui/FoodProductImage';
import { TextField } from '../ui/FormFields';
import { Icon } from '../ui/Icon';

interface FoodItemManagerExtendedProps extends FoodItemManagerProps {
  mediaRepository?: MediaRepository;
}

export function FoodItemManager({
  categories,
  catalogVersion,
  items,
  mediaRepository = defaultMediaRepository,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
}: FoodItemManagerExtendedProps) {
  const [edit, setEdit] = useState<{ id: EntityId; version?: number } | null>(null);
  const editingItemId = edit?.id;
  const [assignments, setAssignments] = useState<FoodMealAssignment[]>([]);
  const [nameTa, setNameTa] = useState('');
  const [descriptionTa, setDescriptionTa] = useState('');
  const [imageRef, setImageRef] = useState<string>('');
  const [imageAssetId, setImageAssetId] = useState<EntityId | undefined>(undefined);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>();
  const [isAvailable, setIsAvailable] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [filterCatId, setFilterCatId] = useState<EntityId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<(FoodItem & { catalogVersion?: number }) | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);
  const labels = TA.admin.itemManager;

  useEffect(() => {
    if (!photo || typeof URL.createObjectURL !== 'function') {
      setPhotoPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const toggleMeal = (mealId: EntityId, defaultRole: EntityId, selected: boolean) => {
    setAssignments((current) => {
      const remaining = current.filter((entry) => entry.categoryId !== mealId);
      return selected ? [...remaining, { categoryId: mealId, dishRole: defaultRole }] : remaining;
    });
    setFormError(null);
  };

  const resetForm = () => {
    setEdit(null);
    setAssignments([]);
    setNameTa('');
    setDescriptionTa('');
    setImageRef('');
    setImageAssetId(undefined);
    setPhoto(null);
    setIsAvailable(true);
    setFormError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const startEdit = (item: FoodItem) => {
    setEdit({ id: item.id, version: catalogVersion });
    setAssignments(getFoodMealAssignments(item));
    setNameTa(item.nameTa);
    setDescriptionTa(item.descriptionTa ?? '');
    setImageRef(item.imageRef ?? '');
    setImageAssetId(item.imageAssetId);
    setPhoto(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsAvailable(item.isAvailable);
    setFormError(null);
    setStatusMessage(null);
    document.getElementById('admin-item-name')?.focus();
  };

  const handlePhotoSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if ((file.type && !file.type.startsWith('image/')) || !file.size) {
      event.currentTarget.value = '';
      setPhoto(null);
      setFormError(labels.imageUploadFailedError);
      return;
    }
    setPhoto(file);
    setFormError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;
    const name = nameTa.trim();
    if (!name) {
      setFormError(labels.nameRequiredError);
      return;
    }
    if (!assignments.length) {
      setFormError(labels.categoryRequiredError);
      return;
    }
    if (assignments.some((entry) => !entry.dishRole)) {
      setFormError(TA.admin.catalog.groupRequired);
      return;
    }
    if (!photo && !imageAssetId && !imageRef) {
      setFormError(labels.photoRequiredError);
      fileInputRef.current?.focus();
      return;
    }

    setFormError(null);
    setStatusMessage(null);
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      if (photo) {
        const url = URL.createObjectURL(photo);
        try {
          const image = new Image();
          image.src = url;
          await image.decode();
        } catch {
          setFormError(labels.imageUploadFailedError);
          return;
        } finally {
          URL.revokeObjectURL(url);
        }
      }

      const fields = {
        nameTa: name,
        mealAssignments: assignments,
        descriptionTa: descriptionTa.trim(),
        isAvailable,
        photo: photo ?? undefined,
      };
      const saved = editingItemId
        ? await onUpdateItem({ ...fields, id: editingItemId }, edit?.version)
        : await onCreateItem(fields);
      if (!saved) return;

      setStatusMessage(editingItemId ? labels.updatedToast : labels.createdToast);
      resetForm();
    } catch {
      setFormError(TA.home.storageErrorTitle);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    if (!(await onDeleteItem(target.id, target.catalogVersion))) return;
    if (editingItemId === target.id) {
      resetForm();
    }
    setStatusMessage(labels.deletedToast);
  };

  const categoryMap = new Map(categories.map((category) => [category.id, category]));
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleItems = items.filter((item) => {
    const matchesCat = filterCatId === 'all' || getFoodMealAssignments(item).some((assignment) => assignment.categoryId === filterCatId);
    const matchesQuery =
      !normalizedQuery ||
      item.nameTa.toLowerCase().includes(normalizedQuery) ||
      (item.descriptionTa ?? '').toLowerCase().includes(normalizedQuery);
    return matchesCat && matchesQuery;
  });

  return (
    <div className="section-stack">
      {statusMessage ? <AlertBanner tone="success">{statusMessage}</AlertBanner> : null}

      <Card className="section-stack">
        <h3 className="section-heading">{editingItemId ? labels.editTitle : labels.addTitle}</h3>

        {categories.length === 0 ? (
          <AlertBanner tone="warning">{labels.noCategoriesWarning}</AlertBanner>
        ) : (
          <>
            {formError ? <AlertBanner tone="error">{formError}</AlertBanner> : null}

            <form onSubmit={handleSubmit} className="section-stack" noValidate>
              <div className="form-grid form-grid-two">
                <TextField id="admin-item-name" label={labels.nameLabel} icon="utensils"
                  required value={nameTa} onChange={setNameTa} placeholder={labels.namePlaceholder} />
                <TextField id="admin-item-desc" label={labels.descLabel} optional
                  value={descriptionTa} onChange={setDescriptionTa} placeholder={labels.descPlaceholder} />
              </div>

              <fieldset className="admin-meal-assignments" disabled={isSubmitting}>
                <legend>{labels.categoryLabel} <span className="field-required">{TA.app.requiredMark}</span></legend>
                <p className="field-hint">{labels.categoryPlaceholder}</p>
                <div className="admin-meal-options">
                  {categories.map((meal) => {
                    const selected = assignments.find((entry) => entry.categoryId === meal.id);
                    const groups = getDishGroups(meal);
                    const groupFieldId = `admin-item-group-${meal.id}`;
                    return (
                      <div className="admin-meal-option" key={meal.id} data-selected={Boolean(selected)}>
                        <label className="admin-meal-option-label">
                          <input type="checkbox" checked={Boolean(selected)} onChange={(event) =>
                            toggleMeal(meal.id, groups[0]?.id ?? '', event.currentTarget.checked)} />
                          <span>{meal.nameTa}</span>
                        </label>
                        {selected && groups.length === 0 ? (
                          <p className="field-hint">{TA.admin.catalog.groupRequired}</p>
                        ) : null}
                        {selected && groups.length > 0 && showsDishGroups(meal) ? (
                          <div className="field-group">
                            <label className="field-label" htmlFor={groupFieldId}>{labels.dishRoleLabel}</label>
                            <select id={groupFieldId} className="field-input" value={selected.dishRole}
                              aria-label={`${meal.nameTa} — ${labels.dishRoleLabel}`}
                              onChange={(event) => {
                                const dishRole = event.currentTarget.value;
                                setAssignments((current) => current.map((entry) =>
                                  entry.categoryId === meal.id ? { ...entry, dishRole } : entry));
                              }}>
                              {groups.map((group) => <option key={group.id} value={group.id}>{group.nameTa}</option>)}
                            </select>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </fieldset>

              <div className="field-group">
                <div className="field-label" id="admin-item-photo-label">
                  <Icon name="image" size={17} />
                  <span>{labels.photoLabel}</span>
                  <span className="field-required" aria-hidden="true">{TA.app.requiredMark}</span>
                </div>
                <div className="admin-photo-picker">
                  {photoPreview || imageRef || imageAssetId ? (
                    <FoodProductImage
                      imageRef={photoPreview || imageRef || undefined}
                      imageAssetId={imageAssetId}
                      mediaRepository={mediaRepository}
                      alt={nameTa || labels.photoLabel}
                      size="md"
                    />
                  ) : null}
                  <div className="admin-photo-upload">
                    <label className="admin-photo-button">
                      <Icon name="image" size={18} />
                      <span id="admin-item-photo-action">{photo || imageRef || imageAssetId ? labels.replacePhotoButton : labels.uploadPhotoButton}</span>
                      <input ref={fileInputRef} type="file" accept={CATALOG_PHOTO_ACCEPT} id="admin-item-photo-upload"
                        aria-labelledby="admin-item-photo-label admin-item-photo-action"
                        aria-describedby={photo ? 'admin-item-photo-name' : undefined}
                        required={!imageAssetId && !imageRef} disabled={isSubmitting} onChange={handlePhotoSelect} />
                    </label>
                    {photo ? <p className="field-hint admin-photo-name" id="admin-item-photo-name">
                      <span className="sr-only">{labels.selectedPhoto} </span>{photo.name}
                    </p> : null}
                  </div>
                </div>
              </div>

              {editingItemId ? (
                <label className="admin-checkbox-row">
                  <input type="checkbox" checked={isAvailable} disabled={isSubmitting}
                    onChange={(event) => setIsAvailable(event.target.checked)} />
                  <span>{labels.availableLabel}</span>
                </label>
              ) : null}

              <div className="btn-row">
                <Button type="submit" variant="primary" disabled={isSubmitting}>
                  <Icon name={editingItemId ? 'check' : 'plus'} size={18} />
                  <span>{editingItemId ? labels.saveButton : labels.addButton}</span>
                </Button>
                {editingItemId ? (
                  <Button type="button" variant="outline" disabled={isSubmitting} onClick={resetForm}>
                    <span>{labels.cancelButton}</span>
                  </Button>
                ) : null}
              </div>
            </form>
          </>
        )}
      </Card>

      {/* Filter & Search Items */}
      <div className="page-title-row">
        <h3 className="section-heading">{labels.sectionTitle}</h3>
        <StatusBadge tone="info">{visibleItems.length}</StatusBadge>
      </div>

      <div className="search-box">
        <span className="search-box-icon" aria-hidden="true">
          <Icon name="search" size={18} />
        </span>
        <input
          type="search"
          className="search-input"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={labels.searchPlaceholder}
          aria-label={labels.searchPlaceholder}
        />
      </div>

      <div className="cat-pill-strip" role="tablist" aria-label={labels.sectionTitle}>
        <button
          type="button"
          role="tab"
          aria-selected={filterCatId === 'all'}
          className={`cat-pill ${filterCatId === 'all' ? 'cat-pill-active' : ''}`}
          onClick={() => setFilterCatId('all')}
        >
          <span>{TA.foodSelector.allCategories}</span>
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={filterCatId === cat.id}
            className={`cat-pill ${filterCatId === cat.id ? 'cat-pill-active' : ''}`}
            onClick={() => setFilterCatId(cat.id)}
          >
            <span>{cat.nameTa}</span>
          </button>
        ))}
      </div>

      {visibleItems.length === 0 ? (
        <EmptyState
          icon="utensils"
          title={labels.emptyTitle}
          description={labels.emptyDesc}
        />
      ) : (
        <div className="order-list">
          {visibleItems.map((item) => (
            <Card key={item.id} className="section-stack">
              <div className="admin-item-header">
                <FoodProductImage
                  imageRef={item.imageRef}
                  imageAssetId={item.imageAssetId}
                  mediaRepository={mediaRepository}
                  alt={item.nameTa}
                  size="sm"
                />
                <div style={{ flex: 1 }}>
                  <h4 style={{ margin: 0, fontSize: 'var(--font-size-base)', fontWeight: 800 }}>
                    {item.nameTa}
                  </h4>
                  {item.descriptionTa ? (
                    <p style={{ margin: '2px 0 0', fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                      {item.descriptionTa}
                    </p>
                  ) : null}
                </div>
                <div className="admin-item-meal-badges">
                  {getFoodMealAssignments(item).map((assignment) => {
                    const meal = categoryMap.get(assignment.categoryId);
                    const group = meal && showsDishGroups(meal)
                      ? getDishGroups(meal).find((entry) => entry.id === assignment.dishRole)
                      : undefined;
                    return <StatusBadge tone="info" key={assignment.categoryId}>
                      {meal?.nameTa ?? 'மற்றவை'}{group ? ` · ${group.nameTa}` : ''}
                    </StatusBadge>;
                  })}
                  <StatusBadge tone={item.isAvailable ? 'success' : 'sample'}>
                    {item.isAvailable ? labels.availableBadge : labels.unavailableBadge}
                  </StatusBadge>
                </div>
              </div>

              <div className="btn-row">
                <Button variant="outline" disabled={isSubmitting} onClick={() => startEdit(item)}>
                  <Icon name="edit" size={16} />
                  <span>{labels.editButton}</span>
                </Button>
                <Button
                  variant="danger"
                  disabled={isSubmitting}
                  onClick={() => setPendingDelete({ ...item, catalogVersion })}
                  aria-label={`${labels.deleteButton} — ${item.nameTa}`}
                >
                  <Icon name="trash" size={16} />
                  <span>{labels.deleteButton}</span>
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ModalConfirm
        open={Boolean(pendingDelete)}
        title={labels.confirmDeleteTitle}
        description={labels.confirmDeleteBody}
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
