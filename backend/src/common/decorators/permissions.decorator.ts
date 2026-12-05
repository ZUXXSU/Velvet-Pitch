import { SetMetadata } from '@nestjs/common';
import type { PermissionKey } from '@velvet/shared';

export const PERMISSIONS_KEY = 'velvet:permissions';
export const PERMISSIONS_MODE_KEY = 'velvet:permissionsMode';

export const RequirePermissions = (...keys: PermissionKey[]): MethodDecorator & ClassDecorator => SetMetadata(PERMISSIONS_KEY, keys);

export const RequireAnyPermission = (...keys: PermissionKey[]): MethodDecorator & ClassDecorator =>
  ((target: object, key?: string | symbol, descriptor?: PropertyDescriptor) => {
    SetMetadata(PERMISSIONS_KEY, keys)(target, key as string, descriptor as PropertyDescriptor);
    SetMetadata(PERMISSIONS_MODE_KEY, 'any')(target, key as string, descriptor as PropertyDescriptor);
  }) as MethodDecorator & ClassDecorator;
