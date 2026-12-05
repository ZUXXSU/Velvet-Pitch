import type { ConfigService } from '../../../config/config.service.js';
import { AcsMailService } from './acs.mail.js';
import type { MailService } from './mail.service.js';
import { PostmarkMailService } from './postmark.mail.js';
import { ResendMailService } from './resend.mail.js';
import { SesMailService } from './ses.mail.js';
import { SmtpMailService } from './smtp.mail.js';

export function createMailService(config: ConfigService): MailService {
  switch (config.get('EMAIL_PROVIDER')) {
    case 'ses':
      return new SesMailService(config);
    case 'acs':
      return new AcsMailService(config);
    case 'resend':
      return new ResendMailService(config);
    case 'postmark':
      return new PostmarkMailService(config);
    case 'smtp':
      return new SmtpMailService(config);
  }
}
