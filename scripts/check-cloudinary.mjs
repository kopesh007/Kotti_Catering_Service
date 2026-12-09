import { randomUUID } from 'node:crypto';
import { getCloudinaryClient } from '../server/cloudinary.mjs';

const testImage = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const publicId = `kotti-connection-check-${randomUUID()}`;
let cloudinary;

function httpStatus(error) {
  return Number.isInteger(error?.http_code) ? ` (HTTP ${error.http_code})` : '';
}

try {
  cloudinary = getCloudinaryClient();
} catch {
  console.error('Fill in the three Cloudinary settings in .env.local.');
  process.exitCode = 1;
}

if (cloudinary) {
  let requestStarted = false;
  try {
    requestStarted = true;
    const asset = await cloudinary.uploader.upload(testImage, {
      public_id: publicId,
      resource_type: 'image',
      overwrite: false,
      timeout: 10_000,
    });
    if (asset.public_id !== publicId || !asset.secure_url?.startsWith('https://')) {
      throw new Error('Unexpected upload response.');
    }

    const response = await fetch(asset.secure_url, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) {
      throw new Error('Image delivery verification failed.');
    }
    console.log('Cloudinary upload and HTTPS delivery verified.');
  } catch (error) {
    console.error(`Cloudinary upload or delivery verification failed${httpStatus(error)}.`);
    process.exitCode = 1;
  } finally {
    if (requestStarted) {
      try {
        const removed = await cloudinary.uploader.destroy(publicId, {
          resource_type: 'image',
          invalidate: true,
          timeout: 10_000,
        });
        if (removed.result !== 'ok' && removed.result !== 'not found') throw new Error('Unexpected cleanup response.');
        console.log('No test image remains in the Cloudinary library.');
      } catch (error) {
        console.error(`Cloudinary could not confirm removal of test image ${publicId}${httpStatus(error)}.`);
        process.exitCode = 1;
      }
    }
  }
}
