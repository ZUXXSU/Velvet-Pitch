import { SetMetadata } from '@nestjs/common';

export const BRAND_SCOPE_KEY = 'velvet:brandScope';

export const BrandScoped = (): MethodDecorator & ClassDecorator => SetMetadata(BRAND_SCOPE_KEY, true);
