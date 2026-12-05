import { Global, Module } from '@nestjs/common';
import { ConfigService } from '../../config/config.service.js';
import { OtpProvider } from '../otp/otp.provider.js';
import { createOtpProvider } from '../otp/otp.factory.js';
import { createKmsService } from './kms/kms.factory.js';
import { KmsService } from './kms/kms.service.js';
import { createMailService } from './mail/mail.factory.js';
import { MailService } from './mail/mail.service.js';
import { createStorageService } from './storage/storage.factory.js';
import { StorageService } from './storage/storage.service.js';

@Global()
@Module({
  providers: [
    { provide: StorageService, useFactory: (c: ConfigService) => createStorageService(c), inject: [ConfigService] },
    { provide: KmsService, useFactory: (c: ConfigService) => createKmsService(c), inject: [ConfigService] },
    { provide: MailService, useFactory: (c: ConfigService) => createMailService(c), inject: [ConfigService] },
    {
      provide: OtpProvider,
      useFactory: (c: ConfigService, mail: MailService) => createOtpProvider(c, mail),
      inject: [ConfigService, MailService],
    },
  ],
  exports: [StorageService, KmsService, MailService, OtpProvider],
})
export class CloudModule {}
