import { useState, type FormEvent } from 'react';
import { TA } from '../../i18n/ta';
import type { DishGroup, FoodCategory, UpdateFoodCategoryInput } from '../../models/category';
import { createStableId } from '../../models/common';
import { getDishGroups, showsDishGroups } from '../../services/dishGroups';
import { Button } from '../ui/Button';
import { AlertBanner, Card, ModalConfirm } from '../ui/Card';
import { TextField } from '../ui/FormFields';

interface DishGroupManagerProps {
  category: FoodCategory;
  onUpdate: (input: UpdateFoodCategoryInput) => Promise<boolean>;
}

export function DishGroupManager({ category, onUpdate }: DishGroupManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameTa, setNameTa] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [pendingDelete, setPendingDelete] = useState<DishGroup | null>(null);
  const [busy, setBusy] = useState(false);
  const labels = TA.admin.catalog;
  const actions = TA.admin.categoryManager;
  const groups = getDishGroups(category);

  async function save(change: Omit<UpdateFoodCategoryInput, 'id'>) {
    setBusy(true);
    try {
      return await onUpdate({ id: category.id, ...change });
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !nameTa.trim() || !nameEn.trim()) return;
    const names = { nameTa: nameTa.trim(), nameEn: nameEn.trim() };
    const dishGroups = editingId
      ? groups.map((group) => group.id === editingId ? { ...group, ...names } : group)
      : [...groups, { id: createStableId('group'), ...names }];
    if (await save({ dishGroups })) {
      setNameTa('');
      setNameEn('');
      setEditingId(null);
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
            <strong>{group.nameTa}</strong>
            <div className="btn-row">
              <Button variant="outline" size="sm" disabled={busy} onClick={() => {
                setEditingId(group.id);
                setNameTa(group.nameTa);
                setNameEn(group.nameEn ?? '');
              }}>{labels.renameGroup}</Button>
              <Button variant="danger" size="sm" disabled={busy} onClick={() => setPendingDelete(group)}>
                {labels.deleteGroup}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <form className="section-stack" onSubmit={submit}>
        <TextField id="admin-dish-group-name" label={labels.groupName} required value={nameTa} onChange={setNameTa} />
        <TextField id="admin-dish-group-name-en" label={labels.englishNameLabel} required value={nameEn} onChange={setNameEn} />
        <div className="btn-row">
          <Button type="submit" disabled={busy || !nameTa.trim() || !nameEn.trim()}>{editingId ? actions.saveButton : labels.addGroup}</Button>
          {editingId ? <Button variant="outline" onClick={() => {
            setEditingId(null);
            setNameTa('');
            setNameEn('');
          }}>{actions.cancelButton}</Button> : null}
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
          void save({ dishGroups: groups.filter((group) => group.id !== id) }).then((saved) => {
            if (saved && editingId === id) {
              setEditingId(null);
              setNameTa('');
              setNameEn('');
            }
          });
        }}
      />
    </Card>
  );
}
