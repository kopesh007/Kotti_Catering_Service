import { useEffect, useState } from 'react';
import { TA } from '../../i18n/ta';
import { CATALOG_PHOTO_ACCEPT } from '../../services/catalogPhoto';
import { FoodProductImage } from '../ui/FoodProductImage';
import { Icon } from '../ui/Icon';

interface CategoryPhotoPickerProps {
  id: string;
  photo: File | null;
  imageRef?: string;
  imageAssetId?: string;
  disabled: boolean;
  onChange: (photo: File) => void;
}

export function CategoryPhotoPicker({ id, photo, imageRef, imageAssetId, disabled, onChange }: CategoryPhotoPickerProps) {
  const [preview, setPreview] = useState<string>();
  const labels = TA.admin.itemManager;

  useEffect(() => {
    if (!photo) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  return (
    <div className="field-group">
      <div className="field-label" id={`${id}-label`}>{labels.photoLabel}</div>
      <div className="admin-photo-picker">
        {preview || imageRef || imageAssetId ? (
          <FoodProductImage imageRef={preview ?? imageRef} imageAssetId={imageAssetId} alt="" />
        ) : null}
        <div className="admin-photo-upload">
          <label className="admin-photo-button">
            <Icon name="image" size={18} />
            <span id={`${id}-action`}>{photo || imageRef || imageAssetId ? labels.replacePhotoButton : labels.uploadPhotoButton}</span>
            <input
              type="file"
              accept={CATALOG_PHOTO_ACCEPT}
              aria-labelledby={`${id}-label ${id}-action`}
              aria-describedby={photo ? `${id}-filename` : undefined}
              disabled={disabled}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) onChange(file);
                event.currentTarget.value = '';
              }}
            />
          </label>
          {photo ? <p className="field-hint admin-photo-name" id={`${id}-filename`}>{photo.name}</p> : null}
        </div>
      </div>
    </div>
  );
}
