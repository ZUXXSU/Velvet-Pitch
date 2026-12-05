# plugin/cloud/certs

TLS material for the local cloud emulators. Nothing here ships to production, and the generated files are not committed.

## Generate

```sh
plugin/cloud/scripts/gen-certs.sh
```

The script uses `mkcert` when it is installed (and runs `mkcert -install` so your host browser trusts the CA). Otherwise it falls back to `openssl`. Set `VELVET_FORCE_OPENSSL=1` to force openssl, or `VELVET_SKIP_TRUST=1` to skip installing the CA into the host trust store.

| File | Purpose |
|---|---|
| `plugin/shared/ca/ca.pem` | Local plugin root CA. Shared by floci-az now and by `plugin/gateway` later. Containers trust it through `NODE_EXTRA_CA_CERTS=/plugin/shared/ca/ca.pem`. |
| `plugin/shared/ca/ca-key.pem` | CA private key (mode 600). Keep it local. |
| `plugin/cloud/certs/floci-az.pem` / `floci-az-key.pem` | Leaf certificate for floci-az. SANs: `floci-az`, `az.localhost.floci.io`, `localhost.floci.io`, `localhost`, `127.0.0.1`, `10.0.2.2`, `::1`. |
| `plugin/cloud/certs/floci-az-fullchain.pem` | Leaf followed by the CA. |

## Other leaf certificates

Pass a name and the hostnames to issue another certificate from the same CA, for example for the gateway:

```sh
VELVET_CERT_OUT=plugin/gateway/certs plugin/cloud/scripts/gen-certs.sh gateway api.razorpay.com '*.s3.ap-south-1.amazonaws.com' '*.blob.core.windows.net' '*.vault.azure.net'
```

## Android emulator

The Android emulator reaches the host as `10.0.2.2`. To trust the CA there, install `plugin/shared/ca/ca.pem` as a user CA, and make sure the debug build's network security config trusts user CAs.
