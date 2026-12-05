import { awsAdapter } from './aws.js';
import { azureAdapter } from './azure.js';
import { gcpAdapter } from './gcp.js';
import { CLOUD_IDS, type CloudAdapter, type CloudId } from './types.js';

export const adapters: Record<CloudId, CloudAdapter> = {
  aws: awsAdapter,
  azure: azureAdapter,
  gcp: gcpAdapter,
};

export function getAdapter(cloud: string): CloudAdapter {
  if (!(CLOUD_IDS as readonly string[]).includes(cloud)) {
    throw new Error(`Unknown cloud "${cloud}". Expected one of: ${CLOUD_IDS.join(', ')}.`);
  }
  return adapters[cloud as CloudId];
}

export * from './types.js';
