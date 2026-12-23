import { ConfigService } from '@nestjs/config';
import { StorageService } from '../src/modules/storage/storage.service';

describe('StorageService signed URL verification', () => {
  const service = new StorageService(
    {} as any,
    new ConfigService({ STORAGE_SIGNING_SECRET: 'unit-test-secret-key-32-characters' }),
  );

  it('validates active mock signatures and rejects expired or tampered tokens', () => {
    const now = 1700000000;
    const exp = now + 60;
    const sig = (service as any).computeSignature('asset-1', exp);

    expect(service.verifyMockSignedToken('asset-1', exp, sig, now)).toBe(true);
    expect(service.verifyMockSignedToken('asset-1', exp, sig, exp + 1)).toBe(false);
    expect(service.verifyMockSignedToken('asset-2', exp, sig, now)).toBe(false);
    expect(service.verifyMockSignedToken('asset-1', exp, 'bad-signature', now)).toBe(false);
  });
});
