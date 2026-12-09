import { useState, type FormEvent } from 'react';
import { TA } from '../../i18n/ta';
import type { DishGroup, FoodCategory, UpdateFoodCategoryInput } from '../../models/category';
import { createStableId } from '../../models/common';
import { getDishGroups, showsDishGroups } from '../../services/dishGroups';
import { Button } from '../ui/Button';
import { AlertBanner, Card, ModalConfirm } from '../ui/Card';
import { FoodProductImage } from '../ui/FoodProductImage';
import { CategoryPhotoPicker } from './CategoryPhotoPicker';
import { TextField } from '../ui/FormFields';

interface DishGroupManagerProps {
  category: FoodCategory;
  catalogVersion?: number;
  onUpdate: (input: UpdateFoodCategoryInput, expectedVersion?: number) => Promise<boolean>;
}

export function DishGroupManager({ category, catalogVersion, onUpdate }: DishGroupManagerProps) {
  const [edit, setEdit] = useState<{ id: string; version?: number } | null>(null);
  const editingId = edit?.id;
  const [photo, setPhoto] = useState<File | null>(null);
  const [nameTa, setNameTa] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [pendingDelete, setPendingDelete] = useState<(DishGroup & { catalogVersion?: number }) | null>(null);
  const [busy, setBusy] = useState(false);
  const labels = TA.admin.catalog;
  const actions = TA.admin.categoryManager;
  const groups = getDishGroups(category);
  const editingGroup = groups.find((group) => group.id === editingId);

  function resetForm() {
    setEdit(null);
    setNameTa('');
    setNameEn('');
    setPhoto(null);
  }

  async function save(change: Omit<UpdateFoodCategoryInput, 'id'>, expectedVersion = catalogVersion) {
    setBusy(true);
    try {
      return await onUpdate({ id: category.id, ...change }, expectedVersion);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !nameTa.trim() || !nameEn.trim()) return;
    const names = { nameTa: nameTa.trim(), nameEn: nameEn.trim() };
    const id = editingId ?? createStableId('group');
    const dishGroups = editingId
      ? groups.map((group) => group.id === id ? { ...group, ...names } : group)
      : [...groups, { id, ...names }];
    if (await save({ dishGroups, photo: photo ?? undefined, photoGroupId: photo ? id : undefined }, edit?.version)) {
      resetForm();
    }
  }

  return (
    <Card className="section-stack">
      <label className="admin-checkbox-row">
        <input type="checkbox" disabled={busy} checked={showsDishGroups(category)}
          onChange={(event) => void save({ showDishGroups: event.target.checked })} />
        {labels.showGroups}
      </label>
      {groups.length === 0 ? <AlertBanner tone="info">{labels.groupRequired}</AlertBanner> : null}
      <ul className="order-list">
        {groups.map((group) => (
          <li key={group.id} className="page-title-row">
            <div className="admin-category-title">
              {group.imageRef ? <FoodProductImage imageRef={group.imageRef} alt="" size="sm" /> : null}
              <strong>{group.nameTa}</strong>
            </div>
            <div className="btn-row">
              <Button variant="outline" size="sm" disabled={busy} onClick={() => {
                setEdit({ id: group.id, version: catalogVersion });
                setPhoto(null);
                setNameTa(group.nameTa);
                setNameEn(group.nameEn ?? '');
              }}>{actions.editButton}</Button>
              <Button variant="danger" size="sm" disabled={busy} onClick={() => setPendingDelete({ ...group, catalogVersion })}>
                {labels.deleteGroup}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <form className="section-stack" onSubmit={submit}>
        <TextField id="admin-dish-group-name" label={labels.groupName} required value={nameTa} onChange={setNameTa} />
        <TextField id="admin-dish-group-name-en" label={labels.englishNameLabel} required value={nameEn} onChange={setNameEn} />
        <CategoryPhotoPicker id="admin-dish-group-photo" photo={photo} imageRef={editingGroup?.imageRef}
          disabled={busy} onChange={setPhoto} />
        <div className="btn-row">
          <Button type="submit" disabled={busy || !nameTa.trim() || !nameEn.trim()}>{editingId ? actions.saveButton : labels.addGroup}</Button>
          {editingId ? <Button variant="outline" disabled={busy} onClick={resetForm}>{actions.cancelButton}</Button> : null}
        </div>
      </form>
      <ModalConfirm
        open={Boolean(pendingDelete)}
        title={labels.deleteGroup}
        description={pendingDelete?.nameTa ?? ''}
        confirmLabel={actions.confirmDeleteYes}
        cancelLabel={actions.confirmDeleteNo}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete || busy) return;
          const id = pendingDelete.id;
          setPendingDelete(null);
          void save({ dishGroups: groups.filter((group) => group.id !== id) }, pendingDelete.catalogVersion).then((saved) => {
            if (saved && editingId === id) resetForm();
          });
        }}
      />
    </Card>
  );
}
