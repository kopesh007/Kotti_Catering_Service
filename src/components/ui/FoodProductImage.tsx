import { useEffect, useState } from 'react';
import { defaultMediaRepository, type MediaRepository } from '../../storage/mediaRepository';
import { Icon } from './Icon';

interface FoodProductImageProps {
  imageRef?: string;
  imageAssetId?: string;
  mediaRepository?: MediaRepository;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASS: Record<NonNullable<FoodProductImageProps['size']>, string> = {
  sm: 'food-thumb-sm',
  md: 'food-thumb-md',
  lg: 'food-thumb-lg',
};

export function useResolvedFoodImageUrl(
  imageRef?: string,
  imageAssetId?: string,
  mediaRepository: MediaRepository = defaultMediaRepository
): string | null {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(imageRef ?? null);

  useEffect(() => {
    let active = true;

    if (imageRef) {
      setResolvedUrl(imageRef);
      return () => {
        active = false;
      };
    }

    if (!imageAssetId) {
      setResolvedUrl(null);
      return () => {
        active = false;
      };
    }

    void mediaRepository.resolveDisplayUrl(imageAssetId).then((url) => {
      if (active) {
        setResolvedUrl(url);
      }
    });

    return () => {
      active = false;
    };
  }, [imageRef, imageAssetId, mediaRepository]);

  return resolvedUrl;
}

export function FoodProductImage({
  imageRef,
  imageAssetId,
  mediaRepository = defaultMediaRepository,
  alt,
  size = 'md',
  className,
}: FoodProductImageProps) {
  const resolvedUrl = useResolvedFoodImageUrl(imageRef, imageAssetId, mediaRepository);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [resolvedUrl]);

  if (!resolvedUrl || hasError) {
    return (
      <div
        className={`food-thumb food-thumb-fallback ${SIZE_CLASS[size]} ${className ?? ''}`.trim()}
        role="img"
        aria-label={alt}
      >
        <Icon name="utensils" size={size === 'sm' ? 20 : 28} />
      </div>
    );
  }

  return (
    <div className={`food-thumb ${SIZE_CLASS[size]} ${className ?? ''}`.trim()}>
      <img
        crossOrigin={resolvedUrl.startsWith('https://res.cloudinary.com/') ? 'anonymous' : undefined}
        src={resolvedUrl}
        alt={alt}
        className="food-real-img"
        loading="lazy"
        onError={() => setHasError(true)}
      />
    </div>
  );
}
