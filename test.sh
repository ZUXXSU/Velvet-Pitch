#!/usr/bin/env bash
set -u

ROOT="$(cd "$(dirname "$0")" && pwd)"
BASE_URL="${BASE_URL:-http://localhost:8090}"
MAIL_URL="${MAIL_URL:-http://localhost:4566/__mail}"
ONLY=""
VERBOSE=0
CLEANUP=1

while [ $# -gt 0 ]; do
  case "$1" in
    --only) ONLY="$2"; shift 2 ;;
    --only=*) ONLY="${1#--only=}"; shift ;;
    -v|--verbose) VERBOSE=1; shift ;;
    --cleanup) CLEANUP=1; shift ;;
    --no-cleanup) CLEANUP=0; shift ;;
    -h|--help)
      echo "usage: $0 [--only <module>] [-v] [--cleanup|--no-cleanup]"
      echo "modules: health auth me core pages creator marketplace brand money intel admin privacy webhooks"
      echo "env: BASE_URL MAIL_URL DATABASE_URL CREATOR_EMAIL BRAND_EMAIL BRAND_PASSWORD ADMIN_EMAIL ADMIN_PASSWORD ADMIN_TOTP_SECRET"
      exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done

for bin in curl jq node; do
  command -v "$bin" >/dev/null 2>&1 || { echo "missing dependency: $bin" >&2; exit 2; }
done

envval() {
  local v
  v="$(grep -E "^$1=" "$ROOT/.env" 2>/dev/null | tail -1 | cut -d= -f2-)"
  v="${v%\"}"; v="${v#\"}"
  printf '%s' "$v"
}

RUN_ID="$(date +%s)$RANDOM"
ADMIN_EMAIL="${ADMIN_EMAIL:-$(envval SEED_ADMIN_EMAIL)}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@velvetpitch.com}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-$(envval SEED_ADMIN_PASSWORD)}"
ADMIN_TOTP_SECRET="${ADMIN_TOTP_SECRET:-$(envval SEED_ADMIN_TOTP_SECRET)}"
DEMO_PASSWORD="$(envval SEED_DEMO_PASSWORD)"
DEMO_PASSWORD="${DEMO_PASSWORD:-Velvet@12345}"
BRAND_EMAIL="${BRAND_EMAIL:-ananya@kaya.com}"
BRAND_PASSWORD="${BRAND_PASSWORD:-$DEMO_PASSWORD}"
BRAND_ANALYST_EMAIL="${BRAND_ANALYST_EMAIL:-meher@kaya.com}"
CREATOR_EMAIL="${CREATOR_EMAIL:-apitest.creator.$RUN_ID@velvet-test.test}"

TMPD="$(mktemp -d "${TMPDIR:-/tmp}/velvet-api-test.XXXXXX")"
trap 'rm -rf "$TMPD"' EXIT
R="$TMPD/resp.json"
H="$TMPD/headers.txt"
RESULTS="$TMPD/results.tsv"
COVER="$TMPD/covered.txt"
: > "$RESULTS"; : > "$COVER"

if [ -t 1 ]; then GREEN=$'\033[32m'; RED=$'\033[31m'; YEL=$'\033[33m'; DIM=$'\033[2m'; RST=$'\033[0m'; else GREEN=""; RED=""; YEL=""; DIM=""; RST=""; fi

PASS=0; FAIL=0; SKIP=0
CODE=000
T_none=""; T_creator=""; T_brand=""; T_analyst=""; T_admin=""
ZERO_UUID="00000000-0000-4000-8000-000000000000"

tok_for() {
  case "$1" in
    none) printf '' ;;
    creator) printf '%s' "$T_creator" ;;
    brand) printf '%s' "$T_brand" ;;
    analyst) printf '%s' "$T_analyst" ;;
    admin) printf '%s' "$T_admin" ;;
  esac
}

xff() { printf '10.%d.%d.%d' $((RANDOM % 250 + 1)) $((RANDOM % 250 + 1)) $((RANDOM % 250 + 1)); }

call() {
  local tok="$1" method="$2" path="$3" body="${4-}" attempt=0 wait
  local args
  while :; do
    args=(-s -m 60 -o "$R" -D "$H" -w '%{http_code}' -X "$method" -H "X-Forwarded-For: $(xff)" -H "Accept: application/json")
    [ -n "$tok" ] && args+=(-H "Authorization: Bearer $tok")
    [ -n "$body" ] && args+=(-H "Content-Type: application/json" --data "$body")
    CODE="$(curl "${args[@]}" "$BASE_URL$path" 2>/dev/null)"
    [ -z "$CODE" ] && CODE=000
    if [ "$CODE" = "429" ] && [ $attempt -lt 4 ]; then
      wait="$(grep -i '^retry-after:' "$H" | tr -dc '0-9' | head -c 4)"
      [ -z "$wait" ] && wait=15
      [ "$wait" -gt 65 ] && wait=65
      [ "$wait" -lt 1 ] && wait=1
      [ $VERBOSE -eq 1 ] && echo "${DIM}  429 on $method $path, retrying in ${wait}s${RST}" >&2
      sleep "$wait"
      attempt=$((attempt + 1))
      continue
    fi
    break
  done
}

jv() { jq -r "$1 // empty" "$R" 2>/dev/null | head -1; }

expand() {
  local s="$1" out="" name val
  while [[ "$s" == *"{"*"}"* ]]; do
    out="$out${s%%\{*}"
    s="${s#*\{}"
    name="${s%%\}*}"
    s="${s#*\}}"
    eval "val=\"\${P_$name-}\""
    [ -z "$val" ] && val="__missing_${name}__"
    out="$out$val"
  done
  printf '%s' "$out$s"
}

want() {
  case "$1" in
    *[!0-9x\|]*) return 1 ;;
  esac
  local IFS='|' p
  for p in $2; do
    [[ "$1" == $(printf '%s' "$p" | tr x '?') ]] && return 0
  done
  return 1
}

in_scope() { [ -z "$ONLY" ] || [ "$ONLY" = "$1" ]; }

record() {
  local status="$1" mod="$2" label="$3" got="$4" exp="$5" note="${6-}"
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$status" "$mod" "$label" "$got" "$exp" "$note" >> "$RESULTS"
  case "$status" in
    PASS) PASS=$((PASS + 1)); [ $VERBOSE -eq 1 ] && printf '%sPASS%s %-10s %-62s %s\n' "$GREEN" "$RST" "$mod" "$label" "$got" ;;
    FAIL) FAIL=$((FAIL + 1)); printf '%sFAIL%s %-10s %-62s got %s want %s %s\n' "$RED" "$RST" "$mod" "$label" "$got" "$exp" "$note" ;;
    SKIP) SKIP=$((SKIP + 1)); [ $VERBOSE -eq 1 ] && printf '%sSKIP%s %-10s %-62s %s\n' "$YEL" "$RST" "$mod" "$label" "$note" ;;
  esac
}

t() {
  local mod="$1" role="$2" method="$3" tpl="$4" body="${5-}" exp="${6:-2xx}" neg="${7:-auto}"
  in_scope "$mod" || return 0
  local path label tok note=""
  path="$(expand "$tpl")"
  label="$method ${tpl%%\?*}"
  [ "$role" != "none" ] && [ "$role" != "creator" ] && [ "$role" != "brand" ] && [ "$role" != "admin" ] && label="$label [$role]"
  echo "$method ${tpl%%\?*}" >> "$COVER"
  if [[ "$path" == *__missing_* ]]; then
    record SKIP "$mod" "$label" "-" "$exp" "missing fixture: $(printf '%s' "$path" | sed -E 's/.*__missing_([A-Za-z0-9_]+)__.*/\1/')"
    FAIL=$((FAIL + 1))
    return 0
  fi
  tok="$(tok_for "$role")"
  if [ "$role" != "none" ] && [ -z "$tok" ]; then
    record SKIP "$mod" "$label" "-" "$exp" "no $role session"
    FAIL=$((FAIL + 1))
    return 0
  fi
  call "$tok" "$method" "$path" "$body"
  if want "$CODE" "$exp"; then
    record PASS "$mod" "$label" "$CODE" "$exp"
  else
    note="$(jq -c '.error // .message // .' "$R" 2>/dev/null | head -c 220)"
    record FAIL "$mod" "$label" "$CODE" "$exp" "$note"
  fi
  [ $VERBOSE -eq 1 ] && [ -s "$R" ] && echo "${DIM}     $(head -c 300 "$R")${RST}"
  cp "$R" "$TMPD/last.json" 2>/dev/null
  if [ "$neg" = "auto" ] && [ "$role" != "none" ]; then
    neg_check "$mod" "$method" "$path" "$tpl" "$body" "$role"
  fi
  cp "$TMPD/last.json" "$R" 2>/dev/null
}

neg_check() {
  local mod="$1" method="$2" path="$3" tpl="$4" body="$5" role="$6" other=""
  local base="${tpl%%\?*}"
  call "" "$method" "$path" "$body"
  if want "$CODE" "401"; then record PASS "$mod" "$method $base [anon]" "$CODE" "401"
  else record FAIL "$mod" "$method $base [anon]" "$CODE" "401" "$(head -c 160 "$R")"; fi
  case "$base" in
    /v1/creator/*) other=brand ;;
    /v1/brand/*) other=creator ;;
    /v1/admin/*) other=brand ;;
    /v1/feed/saved|/v1/feed/*/save|/v1/pages/*/follow) other=brand ;;
  esac
  [ "$role" = "analyst" ] && other=""
  [ -z "$other" ] && return 0
  local tk; tk="$(tok_for "$other")"
  [ -z "$tk" ] && return 0
  call "$tk" "$method" "$path" "$body"
  if want "$CODE" "403"; then record PASS "$mod" "$method $base [as $other]" "$CODE" "403"
  else record FAIL "$mod" "$method $base [as $other]" "$CODE" "403" "$(head -c 160 "$R")"; fi
}

totp() {
  node -e '
const c=require("crypto");const s=process.argv[1].replace(/=+$/,"").toUpperCase();const a="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
let b="";for(const ch of s)b+=a.indexOf(ch).toString(2).padStart(5,"0");
const k=Buffer.from(b.match(/.{8}/g).map(x=>parseInt(x,2)));const t=Buffer.alloc(8);
t.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)+Number(process.argv[2]||0)));
const h=c.createHmac("sha1",k).update(t).digest();const o=h[19]&15;
console.log(String((h.readUInt32BE(o)&0x7fffffff)%1e6).padStart(6,"0"));' "$1" "${2:-0}"
}

LAST_TOTP=""
fresh_totp() {
  local code
  code="$(totp "$ADMIN_TOTP_SECRET")"
  while [ "$code" = "$LAST_TOTP" ]; do sleep 2; code="$(totp "$ADMIN_TOTP_SECRET")"; done
  LAST_TOTP="$code"
  printf '%s' "$code"
}

mail_count() {
  curl -s -m 8 "$MAIL_URL" 2>/dev/null | jq --arg e "$1" '[.[] | select(.raw | contains($e))] | length' 2>/dev/null || echo -1
}

mail_code() {
  local email="$1" before="$2" i n c
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
    n="$(mail_count "$email")"
    if [ "${n:--1}" -gt "$before" ] 2>/dev/null; then
      c="$(curl -s -m 8 "$MAIL_URL" | jq -r --arg e "$email" '[.[] | select(.raw | contains($e))] | last | .raw' | grep -oE 'Your Velvet Pitch code is [0-9]{6}' | grep -oE '[0-9]{6}' | tail -1)"
      [ -n "$c" ] && { printf '%s' "$c"; return 0; }
    fi
    sleep 1
  done
  return 1
}

today_plus() { node -e 'const d=new Date(Date.now()+Number(process.argv[1])*864e5);console.log(d.toISOString().slice(0,10))' "$1"; }
iso_now() { node -e 'console.log(new Date().toISOString().replace(/\.\d+Z$/,"Z"))'; }

printf 'Velvet Pitch API test  base=%s  run=%s%s\n' "$BASE_URL" "$RUN_ID" "${ONLY:+  only=$ONLY}"
call "" GET /health
if [ "$CODE" != "200" ]; then echo "${RED}server not reachable at $BASE_URL (/health -> $CODE)${RST}"; exit 2; fi

OPENAPI="$TMPD/openapi.json"
curl -s -m 20 "$BASE_URL/docs/openapi.json" -o "$OPENAPI" 2>/dev/null

login_brand() {
  call "" POST /v1/auth/login "{\"email\":\"$1\",\"password\":\"$2\"}"
  [ "$CODE" = "200" ] && jv .accessToken
}

login_admin() {
  call "" POST /v1/auth/login "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}"
  local mt; mt="$(jv .mfaToken)"
  [ -z "$mt" ] && { jv .accessToken; return 0; }
  [ -z "$ADMIN_TOTP_SECRET" ] && return 1
  call "" POST /v1/auth/mfa/verify "{\"mfaToken\":\"$mt\",\"code\":\"$(fresh_totp)\"}"
  [ "$CODE" = "200" ] && jv .accessToken
}

login_creator() {
  local before code otp
  MAIL_OK=1
  before="$(mail_count "$CREATOR_EMAIL")"
  if [ "$before" = "-1" ] || [ -z "$before" ]; then MAIL_OK=0; return 1; fi
  call "" POST /v1/auth/otp/send "{\"channel\":\"email\",\"identifier\":\"$CREATOR_EMAIL\",\"purpose\":\"login\"}"
  otp="$(jv .otpId)"
  code="$(mail_code "$CREATOR_EMAIL" "$before")"
  if [ -z "$code" ]; then
    before="$(mail_count "$CREATOR_EMAIL")"
    call "" POST /v1/auth/creator/signup "{\"name\":\"API Test Creator\",\"instagram\":\"apitest_c$RUN_ID\",\"email\":\"$CREATOR_EMAIL\",\"whatsapp\":\"+9197$(printf '%08d' $((RUN_ID % 100000000)))\",\"yearsExperience\":3}"
    otp="$(jv .otpId)"
    code="$(mail_code "$CREATOR_EMAIL" "$before")"
  fi
  [ -z "$code" ] || [ -z "$otp" ] && return 1
  call "" POST /v1/auth/otp/verify "{\"otpId\":\"$otp\",\"code\":\"$code\"}"
  [ "$CODE" = "200" ] && { CREATOR_REFRESH="$(jv .refreshToken)"; jv .accessToken; }
}

echo "${DIM}signing in test identities...${RST}"
CREATOR_REFRESH=""; MAIL_OK=1
T_brand="$(login_brand "$BRAND_EMAIL" "$BRAND_PASSWORD")"
T_analyst="$(login_brand "$BRAND_ANALYST_EMAIL" "$DEMO_PASSWORD")"
T_admin="$(login_admin)"
T_creator="$(login_creator)"
[ -z "$T_creator" ] && [ "$(mail_count "$CREATOR_EMAIL")" = "-1" ] && MAIL_OK=0
printf '  creator=%s brand=%s analyst=%s admin=%s\n' "$([ -n "$T_creator" ] && echo ok || echo FAIL)" "$([ -n "$T_brand" ] && echo ok || echo FAIL)" "$([ -n "$T_analyst" ] && echo ok || echo FAIL)" "$([ -n "$T_admin" ] && echo ok || echo FAIL)"
[ "$MAIL_OK" = "0" ] && echo "${YEL}  mail stand-in at $MAIL_URL is unreachable: creator OTP login impossible${RST}"

echo "${DIM}preparing fixtures...${RST}"
DEADLINE="$(today_plus 30)"
CAMP_BODY() { printf '{"title":"API Test %s %s","type":"paid","contentType":"reel","budgetPaise":1500000,"deliverables":["1 reel"],"slots":5,"deadline":"%s","guidelines":"Automated API test fixture","criteria":{}}' "$1" "$RUN_ID" "$DEADLINE"; }
mk_campaign() {
  call "$T_brand" POST /v1/brand/campaigns "$(CAMP_BODY "$1")"
  local id; id="$(jv .id)"; [ -z "$id" ] && id="$(jv .campaign.id)"
  [ -z "$id" ] && return 0
  [ -n "$T_admin" ] && call "$T_admin" PATCH "/v1/admin/campaigns/$id" '{"creditCost":0}'
  call "$T_brand" POST "/v1/brand/campaigns/$id/publish"
  if [ "$CODE" -ge 400 ] 2>/dev/null && [ -n "$T_admin" ]; then call "$T_admin" PATCH "/v1/admin/campaigns/$id" '{"status":"live"}'; fi
  printf '%s' "$id"
}
FIXTURES=""
if [ -n "$T_brand" ]; then
  P_fx1="$(mk_campaign F1)"; P_fx2="$(mk_campaign F2)"; P_fx3="$(mk_campaign F3)"; P_fx4="$(mk_campaign F4)"; P_fx5="$(mk_campaign F5)"
  FIXTURES="$P_fx1 $P_fx2 $P_fx3 $P_fx4 $P_fx5"
  P_brandId="$(node -e 'try{console.log(JSON.parse(Buffer.from(process.argv[1].split(".")[1],"base64url")).bid||"")}catch(e){}' "$T_brand")"
  call "$T_brand" GET /v1/brand/pages; P_pageId="$(jv '.data[0].id')"; P_slug="$(jv '.data[0].slug')"
fi
if [ -n "$T_creator" ]; then
  call "$T_creator" GET /v1/creator/profile; P_creatorId="$(jv .id)"
  for i in 1 2 3 4 5; do
    eval "fx=\${P_fx$i-}"
    [ -z "$fx" ] && continue
    call "$T_creator" POST "/v1/campaigns/$fx/apply" '{"note":"API test application"}'
    eval "P_app$i=\"$(jv .application.id)\""
  done
fi
if [ -n "$T_admin" ]; then
  call "$T_admin" GET "/v1/admin/creators?pageSize=1"; P_demoCreatorId="$(jv '.data[0].id')"
  call "$T_admin" GET "/v1/admin/brands?pageSize=1"; P_demoBrandId="$(jv '.data[0].id')"
  [ -z "${P_creatorId-}" ] && P_creatorId="$P_demoCreatorId"
fi
P_zero="$ZERO_UUID"

echo "${DIM}running tests...${RST}"

t health none GET /health
t health none GET /health/live
t health none GET /health/ready
t health none GET /.well-known/jwks.json

t auth none POST /v1/auth/otp/send '{"channel":"email","identifier":"nobody.'$RUN_ID'@velvet-test.test","purpose":"login"}'
t auth none POST /v1/auth/otp/send '{"channel":"fax","identifier":"x","purpose":"login"}' 400
t auth none POST /v1/auth/otp/verify '{"otpId":"'$ZERO_UUID'","code":"000000"}' 400
t auth none POST /v1/auth/otp/verify '{"otpId":"bad","code":"1"}' 400
t auth none POST /v1/auth/creator/signup '{"name":"API Signup","instagram":"apitest_'$RUN_ID'","email":"apitest.signup.'$RUN_ID'@velvet-test.test","whatsapp":"+9199'$(printf '%08d' $((RUN_ID % 100000000)))'","yearsExperience":1}'
t auth none POST /v1/auth/creator/signup '{"name":"x"}' 400
t auth none POST /v1/auth/brand/signup '{"companyName":"API Test Brand '$RUN_ID'","gstin":"27AAPFU0939F1ZV","workEmail":"apitest.brand.'$RUN_ID'@velvet-test.test","phone":"+919800000002","password":"ApiTest#'$RUN_ID'"}'
t auth none POST /v1/auth/brand/signup '{"companyName":"x","gstin":"bad"}' 400
t auth none POST /v1/auth/login '{"email":"'$BRAND_EMAIL'","password":"'"$BRAND_PASSWORD"'"}'
t auth none POST /v1/auth/login '{"email":"'$BRAND_EMAIL'","password":"wrong-password"}' 401
t auth none POST /v1/auth/login '{}' 400
t auth none POST /v1/auth/google '{"idToken":"invalid-google-id-token-0000000000"}' '400|401'
call "" POST /v1/auth/login "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}"; P_mfaToken="$(jv .mfaToken)"
t auth none POST /v1/auth/mfa/webauthn/options '{"mfaToken":"{mfaToken}"}' '200|400|404|409'
t auth none POST /v1/auth/mfa/webauthn/verify '{"mfaToken":"{mfaToken}","response":{}}' '400|401'
t auth none POST /v1/auth/mfa/passkey/options '{"mfaToken":"{mfaToken}"}' '200|400|404|409'
t auth none POST /v1/auth/mfa/passkey/verify '{"mfaToken":"{mfaToken}","response":{}}' '400|401'
t auth none POST /v1/auth/mfa/totp/enroll '{"mfaToken":"{mfaToken}"}' '400|409'
t auth none POST /v1/auth/mfa/totp/enroll/verify '{"mfaToken":"{mfaToken}","code":"000000"}' '400|401|409'
t auth none POST /v1/auth/mfa/verify '{"mfaToken":"{mfaToken}","code":"'"$(fresh_totp)"'"}'
t auth none POST /v1/auth/mfa/verify '{"mfaToken":"short","code":"1"}' 400
t auth admin POST /v1/auth/mfa/totp/setup '' '200|201|409'
t auth admin POST /v1/auth/mfa/totp/enable '{"code":"000000"}' '400|401|409'
t auth admin POST /v1/auth/mfa/totp/confirm '{"code":"000000"}' '400|401|409'
t auth admin POST /v1/auth/webauthn/register/options
t auth admin POST /v1/auth/webauthn/register/verify '{"response":{}}' 400
t auth admin POST /v1/auth/mfa/passkeys/options
t auth admin POST /v1/auth/mfa/passkeys '{"response":{}}' 400
t auth admin GET /v1/auth/mfa/devices
t auth admin DELETE /v1/auth/mfa/devices/{zero} '' 404
t auth admin POST /v1/auth/step-up/options
t auth admin POST /v1/auth/step-up/verify '{"method":"totp","code":"'"$(fresh_totp)"'"}'
t auth admin POST /v1/auth/step-up '{"code":"000000"}' '400|401'
t auth admin POST /v1/auth/step-up/passkey/options '' '200|400|404|409'
t auth admin POST /v1/auth/step-up/passkey/verify '{"response":{}}' '400|401'
t auth none POST /v1/auth/password/forgot '{"email":"nobody.'$RUN_ID'@velvet-test.test"}'
t auth none POST /v1/auth/password/reset '{"token":"invalid-reset-token-000000000000","password":"NewPass#123456"}' '400|401'
t auth none POST /v1/auth/password/set '{"token":"invalid-reset-token-000000000000","password":"NewPass#123456"}' '400|401'
t auth analyst POST /v1/auth/password/change '{"currentPassword":"wrong-current","newPassword":"NewPass#123456"}' '400|401'
t auth brand POST /v1/auth/switch-brand '{"brandId":"{brandId}"}'
t auth brand POST /v1/auth/switch-brand '{"brandId":"'$ZERO_UUID'"}' '403|404' -
T_tmp="$(login_brand "$BRAND_ANALYST_EMAIL" "$DEMO_PASSWORD")"
call "" POST /v1/auth/login "{\"email\":\"$BRAND_ANALYST_EMAIL\",\"password\":\"$DEMO_PASSWORD\"}"; P_refresh="$(jv .refreshToken)"
t auth none POST /v1/auth/refresh '{"refreshToken":"{refresh}"}'
t auth none POST /v1/auth/refresh '{"refreshToken":"invalid-refresh-token-0000000000"}' 401
P_logoutTok="$(jv .accessToken)"
if in_scope auth; then
  echo "POST /v1/auth/logout" >> "$COVER"
  call "$P_logoutTok" POST /v1/auth/logout
  if want "$CODE" "2xx"; then record PASS auth "POST /v1/auth/logout" "$CODE" 2xx; else record FAIL auth "POST /v1/auth/logout" "$CODE" 2xx "$(head -c 160 "$R")"; fi
fi

t me creator GET /v1/me
t me brand GET /v1/me
t me admin GET /v1/me
t me creator GET /v1/me/session
t me brand GET /v1/me/session
t me creator POST /v1/me/devices '{"token":"apitest-device-token-'$RUN_ID'","platform":"android"}'
t me creator POST /v1/me/devices '{"token":"x","platform":"fax"}' 400 -
t me creator DELETE /v1/me/devices '{"token":"apitest-device-token-'$RUN_ID'"}'

t core none GET /v1/meta/lookups
t core creator POST /v1/uploads/presign '{"purpose":"avatar","contentType":"image/png","sizeBytes":1024,"fileName":"a.png"}'
t core creator POST /v1/uploads/presign '{"purpose":"nope","contentType":"x","sizeBytes":-1}' 400 -
t core creator GET /v1/notifications
P_notifId="$(jv '.data[0].id')"; [ -z "$P_notifId" ] && P_notifId="$ZERO_UUID"
t core creator PATCH /v1/notifications/{notifId}/read '' '2xx|404'
t core creator POST /v1/notifications/read-all
t core creator GET /v1/jobs/{zero} '' 404

t pages none GET '/v1/feed?limit=5'
P_feedCursor="$(jv .meta.nextCursor)"
t pages creator GET '/v1/feed?limit=5&type=paid' '' 2xx -
t pages none GET '/v1/feed?limit=500' '' 400
t pages creator POST /v1/feed/{fx1}/save
t pages creator POST /v1/feed/{zero}/save '' 404 -
t pages creator GET '/v1/feed/saved?limit=5'
t pages creator DELETE /v1/feed/{fx1}/save
t pages none GET '/v1/search?q=kaya&type=all&limit=5'
t pages none GET '/v1/search?q=' '' 400
t pages none GET /v1/pages/{slug}
t pages none GET /v1/pages/no-such-page-{zero} '' 404
t pages none GET '/v1/pages/{slug}/campaigns?limit=5'
t pages creator POST /v1/pages/{slug}/follow
t pages creator GET '/v1/creator/following?page=1&pageSize=10'
t pages creator DELETE /v1/pages/{slug}/follow
t pages brand GET /v1/brand/pages
t pages brand POST /v1/brand/pages '{"name":"API Test Page '$RUN_ID'","slug":"api-test-'$RUN_ID'","categoryKey":"beauty","bio":"Automated API test page","website":"https://example.com","socials":{"instagram":"@apitest"}}' 201
P_newPageId="$(jv .id)"
t pages brand POST /v1/brand/pages '{"name":"x"}' 400 -
t pages brand GET /v1/brand/pages/{newPageId}
t pages brand GET /v1/brand/pages/{zero} '' 404 -
t pages brand PATCH /v1/brand/pages/{newPageId} '{"bio":"Updated by API test"}'
t pages analyst PATCH /v1/brand/pages/{newPageId} '{"bio":"analyst"}' 403 -
t pages brand POST /v1/brand/pages/{newPageId}/accounts '{"brandId":"{brandId}","role":"owner"}'
t pages brand DELETE /v1/brand/pages/{newPageId}/accounts/{brandId} '' 409

t creator creator GET /v1/creator/profile
t creator creator PATCH /v1/creator/profile '{"bio":"API test creator bio","city":"Mumbai","state":"Maharashtra","languages":["en","hi"]}'
t creator creator PATCH /v1/creator/profile '{"name":"x"}' 400 -
t creator creator GET /v1/creator/settings
t creator creator PUT /v1/creator/settings '{"notifications":{"email":true},"language":"en"}'
t creator creator GET /v1/creator/blocked-brands
t creator creator POST /v1/creator/blocked-brands '{"brandId":"{demoBrandId}","reason":"api test"}'
t creator creator DELETE /v1/creator/blocked-brands/{demoBrandId}
t creator creator GET /v1/creator/dashboard
t creator creator GET /v1/creator/credits
t creator creator GET /v1/creator/portfolio
t creator creator POST /v1/creator/portfolio '{"brandName":"API Test","title":"API test reel","type":"reel","link":"https://www.instagram.com/reel/apitest'$RUN_ID'/"}'
P_portId="$(jv .id)"
t creator creator PATCH /v1/creator/portfolio/{portId} '{"title":"API test reel (edited)"}'
t creator none GET /v1/portfolio-templates
P_templateId="$(jv '.data[0].id // .[0].id // .data[0].key // .[0].key')"
t creator creator POST /v1/creator/portfolio/export '{"templateId":"{templateId}","itemIds":["{portId}"]}'
P_jobId="$(jv .jobId)"
t core creator GET /v1/jobs/{jobId} '' 2xx -
t creator creator DELETE /v1/creator/portfolio/{portId}
t creator creator GET /v1/creator/socials
t creator creator POST /v1/creator/socials/instagram/connect '' 2xx
t creator creator POST /v1/creator/socials/myspace/connect '' '400|404' -
t creator creator DELETE /v1/creator/socials/youtube '' '2xx|404'
t creator none GET '/v1/social/instagram/callback?code=bad&state=bad' '' '302|400|401'
t creator creator GET /v1/creator/kyc
t creator creator PUT /v1/creator/kyc/pan '{"pan":"ABCPE1234F","nameOnPan":"API Test Creator"}' '2xx|409'
t creator creator PUT /v1/creator/kyc/pan '{"pan":"bad","nameOnPan":"A"}' 400 -
t creator creator POST /v1/creator/kyc/aadhaar/digilocker '' '2xx|409'
call "$T_creator" POST /v1/uploads/presign '{"purpose":"kyc_document","contentType":"application/pdf","sizeBytes":2048,"fileName":"pan.pdf"}'; P_kycKey="$(jv .key)"
if [ -n "$P_kycKey" ]; then
  P_kycUrl="$(jv .uploadUrl)"; P_kycMethod="$(jv .method)"
  printf '%%PDF-1.4 api test\n' > "$TMPD/doc.pdf"
  curl -s -m 20 -o /dev/null -X "${P_kycMethod:-PUT}" -H "Content-Type: application/pdf" --data-binary @"$TMPD/doc.pdf" "$P_kycUrl" 2>/dev/null
fi
t creator creator PUT /v1/creator/kyc/documents/pan '{"key":"{kycKey}"}' '2xx|409'
t creator creator PUT /v1/creator/kyc/bank '{"holderName":"API Test Creator","accountNumber":"123456789012","ifsc":"HDFC0001234"}' '2xx|409'
t creator creator PUT /v1/creator/kyc/gst '{"skip":true}' '2xx|409'
t creator creator POST /v1/creator/kyc/submit '' '2xx|409|422'
t creator creator GET /v1/creator/hashtags
t creator creator GET /v1/creator/payouts
t creator creator GET /v1/creator/invoices
t creator creator POST /v1/creator/invoices '{"brandName":"API Test Brand","items":[{"description":"1 reel","amountPaise":500000}],"applyGst":false,"status":"draft"}'
P_cinvId="$(jv .id)"
t creator creator POST /v1/creator/invoices '{"items":[]}' 400 -
t creator creator POST /v1/creator/invoices/{cinvId}/pdf
t creator creator POST /v1/creator/rate-cards '{"brandName":"API Test Brand","deliverables":"1 reel + 2 stories","ratePaise":2500000}'

t marketplace creator GET '/v1/campaigns?page=1&pageSize=5'
t marketplace creator GET '/v1/campaigns?budgetMin=-5' '' 400 -
t marketplace creator GET /v1/campaigns/{fx1}
t marketplace creator GET /v1/campaigns/{zero} '' 404 -
t marketplace creator POST /v1/campaigns/{fx1}/apply '{"note":"again"}' 409
t marketplace creator GET '/v1/creator/applications?page=1'
t marketplace creator GET /v1/creator/applications/{app1}
t marketplace creator POST /v1/creator/applications/{app3}/withdraw
t marketplace creator GET /v1/creator/applications/{app1}/metrics

t brand brand GET /v1/brand/profile
t brand brand PATCH /v1/brand/profile '{"about":"Kaya Cosmetics (API test touch)"}'
t brand analyst PATCH /v1/brand/profile '{"about":"analyst"}' 403 -
t brand brand GET /v1/brand/settings
t brand brand PUT /v1/brand/settings '{"notifications":{"weeklyReport":true}}'
t brand brand GET /v1/brand/blocked-creators
t brand brand POST /v1/brand/blocked-creators '{"creatorId":"{demoCreatorId}","reason":"api test"}'
t brand brand DELETE /v1/brand/blocked-creators/{demoCreatorId}
t brand brand GET '/v1/brand/campaigns?page=1'
t brand brand POST /v1/brand/campaigns "$(CAMP_BODY Lifecycle)" 201
P_bcId="$(jv .id)"
t brand brand POST /v1/brand/campaigns '{"title":"x"}' 400 -
t brand brand GET /v1/brand/campaigns/{bcId}
t brand brand PATCH /v1/brand/campaigns/{bcId} '{"guidelines":"Edited by API test"}'
t brand brand GET /v1/brand/campaigns/{bcId}/delegation
t brand brand PUT /v1/brand/campaigns/{bcId}/delegation '{"delegateToVelvet":false,"autoApprove":false}'
t brand brand POST /v1/brand/campaigns/{bcId}/publish
t brand brand POST /v1/brand/campaigns/{bcId}/pause
t brand brand POST /v1/brand/campaigns/{bcId}/resume
t brand brand GET /v1/brand/campaigns/{bcId}/posts
t brand brand POST /v1/brand/campaigns/{bcId}/close
t brand brand GET /v1/brand/campaign-requests
t brand brand POST /v1/brand/campaign-requests '{"brief":"API test campaign request brief '$RUN_ID'"}'
P_creqId="$(jv .id)"
t brand brand GET '/v1/brand/applications?campaignId={fx1}'
t brand brand GET /v1/brand/applications/{app1}
t brand brand POST /v1/brand/applications/{app1}/shortlist
t brand brand POST /v1/brand/applications/{app1}/approve
t brand brand POST /v1/brand/applications/{app2}/reject '{"reason":"API test reject"}'
t brand brand POST /v1/brand/applications/bulk '{"ids":["{app4}"],"action":"shortlist"}'
t brand brand POST /v1/brand/applications/bulk '{"ids":[],"action":"nope"}' 400 -
t marketplace creator POST /v1/creator/applications/{app1}/submissions '{"url":"https://www.instagram.com/reel/apitest'$RUN_ID'/","caption":"API test"}'
t brand brand GET '/v1/brand/reports/dashboard?range=30d'
t brand brand GET /v1/brand/reports/campaigns
t brand brand GET /v1/brand/team
t brand brand POST /v1/brand/team/invites '[{"email":"apitest.invite.'$RUN_ID'@velvet-test.test","role":"analyst"}]'
P_inviteId="$(jv '.data[0].id // .[0].id // .invites[0].id')"
t brand brand POST /v1/brand/team/invites/{inviteId}/resend
t brand brand DELETE /v1/brand/team/invites/{inviteId}
call "$T_brand" GET /v1/brand/team; P_memberId="$(jq -r --arg e "$BRAND_ANALYST_EMAIL" '[(.data // .members // .)[]? | select((.email // "") == $e or (.user.email // "") == $e)][0] | (.id // .memberId) // empty' "$R" 2>/dev/null)"
P_memberRole="analyst"
t brand brand PATCH /v1/brand/team/{memberId} '{"role":"{memberRole}"}'
t brand brand DELETE /v1/brand/team/{zero} '' 404
t brand none POST /v1/brand/invites/accept '{"token":"invalid-invite-token-0000000000"}' '400|404'
t brand brand GET /v1/brand/billing/summary
t brand brand GET /v1/brand/invoices
P_binvId="$(jq -r '[(.data // .)[]? | select(.status == "pending")][0].id // empty' "$R" 2>/dev/null)"
t money brand POST /v1/brand/invoices/{binvId}/pay
t money brand POST /v1/brand/payments/verify '{"razorpayOrderId":"order_invalid","razorpayPaymentId":"pay_invalid","razorpaySignature":"bad"}' '400|401|404|422'
t money creator GET /v1/payments/config
t money brand POST /v1/exports '{"scope":"brand_campaign","format":"csv","range":"30d"}'
t money brand POST /v1/exports '{"scope":"nope","format":"doc"}' 400 -
t money creator POST /v1/exports '{"scope":"brand_campaign","format":"csv"}' 403 -

t intel admin GET /v1/admin/creators/{demoCreatorId}/trust
t intel admin POST /v1/admin/creators/{demoCreatorId}/trust/override '{"score":80,"reason":"API test override"}'
t intel admin DELETE /v1/admin/creators/{demoCreatorId}/trust/override
t intel admin POST /v1/admin/creators/{demoCreatorId}/trust/recompute
t intel admin GET /v1/admin/intel/tier-benchmarks
t intel admin GET /v1/admin/intel/hashtags/budget
t intel admin POST /v1/admin/intel/hashtags/search '{"hashtag":"skincare"}'
t intel admin POST /v1/admin/intel/house-accounts '{"platform":"instagram"}' '2xx|400|409'

t admin admin GET /v1/admin/overview
t admin admin GET /v1/admin/reports/overview
t admin admin GET '/v1/admin/creators?page=1&pageSize=5'
t admin admin GET '/v1/admin/creators?pageSize=1000' '' 400 -
t admin admin GET /v1/admin/creators/{demoCreatorId}
t admin admin PATCH /v1/admin/creators/{demoCreatorId} '{"notes":"API test note '$RUN_ID'"}'
t admin admin POST /v1/admin/creators/{demoCreatorId}/reveal-contact '{"reasonCode":"execution_coordination","note":"API test"}'
t admin admin GET '/v1/admin/brands?page=1'
t admin admin POST /v1/admin/brands '{"name":"API Test Brand '$RUN_ID'","category":"beauty","owner":{"name":"API Owner","email":"apitest.owner.'$RUN_ID'@velvet-test.test"}}'
P_newBrandId="$(jv .id)"
t admin admin GET /v1/admin/brands/{newBrandId}
t admin admin PATCH /v1/admin/brands/{newBrandId} '{"city":"Pune"}'
t admin admin POST /v1/admin/brands/{newBrandId}/verify
t admin admin GET '/v1/admin/campaigns?page=1'
t admin admin POST /v1/admin/campaigns '{"brandId":"{newBrandId}","title":"API Admin Campaign '$RUN_ID'","type":"barter","contentType":"post","productValuePaise":200000,"deliverables":["1 post"],"slots":2,"deadline":"'$DEADLINE'"}'
P_acId="$(jv .id)"
t admin admin GET /v1/admin/campaigns/{acId}
t admin admin PATCH /v1/admin/campaigns/{acId} '{"guidelines":"API test"}'
t admin admin GET /v1/admin/campaign-requests
t admin admin PATCH /v1/admin/campaign-requests/{creqId} '{"status":"in_progress","note":"API test"}'
t admin admin GET /v1/admin/approvals
t admin admin GET /v1/admin/applications/{app4}
t admin admin POST /v1/admin/applications/{app4}/approve
t admin admin POST /v1/admin/applications/{app5}/shortlist
t admin admin POST /v1/admin/applications/{app5}/reject '{"reason":"API test"}'
t admin admin GET /v1/admin/execution
t admin admin PATCH /v1/admin/applications/{app1}/stage '{"status":"live","liveLink":"https://www.instagram.com/reel/apitest'$RUN_ID'/"}'
t admin admin GET /v1/admin/kyc
t admin admin GET /v1/admin/kyc/{creatorId}
t admin admin POST /v1/admin/kyc/{creatorId}/documents/pan/view-url '' '2xx|403|404'
t admin admin POST /v1/admin/kyc/{creatorId}/approve '' '2xx|409'
t admin admin POST /v1/admin/kyc/{creatorId}/reject '{"reason":"API test"}' '2xx|409'
t admin admin GET /v1/admin/permissions
t admin admin GET /v1/admin/roles
t admin admin POST /v1/admin/roles '{"key":"apitest_'$RUN_ID'","name":"API Test Role","permissions":["creator.read"]}'
P_roleId="$(jv .id)"
t admin admin POST /v1/admin/roles '{"name":"x"}' 400 -
t admin admin PATCH /v1/admin/roles/{roleId} '{"description":"API test"}'
t admin admin GET /v1/admin/staff
t admin admin POST /v1/admin/staff '{"email":"apitest.staff.'$RUN_ID'@velvet-test.test","name":"API Staff","roleIds":["{roleId}"]}'
P_staffId="$(jv '.id // .user.id // .staff.id')"
t admin admin PATCH /v1/admin/staff/{staffId} '{"title":"API Tester"}'
t admin admin DELETE /v1/admin/roles/{roleId} '' '2xx|409'
t admin admin GET '/v1/admin/audit?pageSize=5'
t admin admin GET '/v1/admin/audit/verify?limit=50'
t admin admin GET /v1/admin/moderation
P_modId="$(jq -r '[(.data // .)[]? | select((.status // "open") == "open" or (.status // "") == "pending")][0].id // empty' "$R" 2>/dev/null)"
t admin admin POST /v1/admin/moderation/{modId}/resolve '{"action":"allow","note":"API test"}'
t admin admin GET /v1/admin/dsr
t admin admin GET /v1/admin/guardian-consents
t admin admin POST /v1/admin/guardian-consents/{zero}/verify '{}' 404
t admin admin POST /v1/admin/guardian-consents/{zero}/reject '{"reason":"x"}' 404
t admin admin GET /v1/admin/incidents
t admin admin POST /v1/admin/incidents '{"title":"API test incident","summary":"Automated API test incident","severity":"low","detectedAt":"'"$(iso_now)"'"}'
P_incId="$(jv .id)"
t admin admin GET /v1/admin/incidents/{incId}
t admin admin PATCH /v1/admin/incidents/{incId} '{"status":"contained"}'
t admin admin POST /v1/admin/incidents/{incId}/notify-users '' '2xx|409|422'
t admin admin DELETE /v1/admin/incidents/{incId}

t money admin GET /v1/admin/invoices
t money admin POST /v1/admin/invoices '{"campaignId":"{fx1}","dueDays":7,"notes":"API test"}'
P_ainvId="$(jv '.id // .invoice.id')"
t money admin POST /v1/admin/invoices/{ainvId}/pdf
t money admin POST /v1/admin/invoices/{ainvId}/credit-notes '{"amountPaise":1000,"reason":"API test credit"}'
t money admin POST /v1/admin/invoices/{ainvId}/void '{"reason":"API test void"}'
t money admin POST /v1/admin/brands/{brandId}/payment-links '{"amountPaise":100000,"description":"API test link"}'
t money admin POST /v1/admin/brands/{brandId}/virtual-account
t money admin GET /v1/admin/brands/{brandId}/billing
t money admin POST /v1/admin/penalties/{zero}/refund '' 404
t money admin GET /v1/admin/fee-rules
P_feeBody="$(jq -c '{creatorPayout: (.creatorPayout // .data.creatorPayout // empty) | {percentBps, minPaise, maxPaise, active}}' "$R" 2>/dev/null)"
t money admin PUT /v1/admin/fee-rules "${P_feeBody:-{\}}"
t money admin GET /v1/admin/payouts
t money admin POST /v1/admin/payouts/{zero}/retry '' 404
t money admin GET /v1/admin/payout-batches
t money admin POST /v1/admin/payout-batches '{"payoutIds":[],"note":"API test"}' '2xx|400|409|422'
t money admin POST /v1/admin/payout-batches/{zero}/release '' 404
t money admin GET /v1/admin/discrepancies
t money admin POST /v1/admin/discrepancies '{"applicationId":"{app1}","note":"API test discrepancy","creatorRatePaise":1000000,"declaredRatePaise":1200000}'
P_discId="$(jv .id)"
t money admin POST /v1/admin/discrepancies/{discId}/resolve '{"creatorRatePaise":1000000,"declaredRatePaise":1000000,"note":"API test"}'
t money admin POST /v1/admin/discrepancies/{zero}/waive '{"note":"x"}' 404
t money admin GET /v1/admin/integrations
P_capability="$(jv '(.data // .)[0].capability')"
P_intBody="$(jq -c '(.data // .)[0] | {enabled, primaryProvider, fallbackProvider, mode}' "$R" 2>/dev/null)"
t money admin PUT /v1/admin/integrations/{capability} "${P_intBody:-{\}}"
t money admin POST /v1/admin/integrations/{capability}/test

t privacy none GET /v1/privacy/notice
t privacy creator GET /v1/privacy/consents
t privacy creator POST /v1/privacy/consents '{"purposeKeys":["marketing"]}'
t privacy creator POST /v1/privacy/consents '{"purposeKeys":[]}' 400 -
t privacy creator DELETE /v1/privacy/consents/marketing
t privacy creator POST /v1/privacy/requests '{"type":"access","details":"API test access request"}'
P_dsrId="$(jv .id)"
t privacy creator GET /v1/privacy/requests
t privacy creator GET /v1/privacy/guardian
t privacy creator POST /v1/privacy/guardian-consents '{"guardianName":"API Guardian","relationship":"mother","guardianEmail":"apitest.guardian.'$RUN_ID'@velvet-test.test","verificationMethod":"existing_user"}' '2xx|409|422'
t privacy admin POST /v1/admin/dsr/{dsrId}/complete '{"resolution":"API test completed"}'

t webhooks none POST /v1/webhooks/razorpay '{"event":"payment.captured"}' '400|401'
t webhooks none POST /v1/webhooks/razorpayx '{"event":"payout.processed"}' '400|401'
t webhooks none POST /v1/webhooks/cashfree '{"type":"PAYMENT_SUCCESS"}' '400|401|404'
t webhooks none POST /v1/webhooks/kyc/signzy '{}' '400|401|404'
t webhooks none POST /v1/webhooks/meta/deauthorize '{}' '400|401'
t webhooks none POST /v1/webhooks/meta/data-deletion '{}' '400|401'
t webhooks none GET '/v1/webhooks/meta/data-deletion/status?id=unknown' '' '2xx|404'

if [ -n "$T_brand" ]; then
  for fx in $FIXTURES ${P_bcId-}; do [ -n "$fx" ] && call "$T_brand" POST "/v1/brand/campaigns/$fx/close"; done
fi

MISS=0
if [ -z "$ONLY" ] && [ -s "$OPENAPI" ]; then
  jq -r '.paths | to_entries[] | .key as $p | .value | keys[] | select(. != "parameters") | "\(ascii_upcase) \($p)"' "$OPENAPI" 2>/dev/null | sort -u > "$TMPD/ops.txt"
  sed -E 's/\{[^}]+\}/{}/g' "$COVER" | sed -E 's#/(instagram|youtube|myspace|pan|marketing|signzy)(/|$)#/{}\2#g' | sort -u > "$TMPD/cov.txt"
  while read -r m p; do
    np="$(printf '%s' "$p" | sed -E 's/\{[^}]+\}/{}/g')"
    if ! grep -qxF "$m $np" "$TMPD/cov.txt"; then
      record FAIL coverage "$m $p" "-" "tested" "operation in OpenAPI not exercised"
      MISS=$((MISS + 1))
    fi
  done < "$TMPD/ops.txt"
fi

echo
printf '%-6s %-12s %-66s %-5s %s\n' RESULT MODULE TEST GOT WANT
sort -t $'\t' -k2,2 -s "$RESULTS" | while IFS=$'\t' read -r st mod label got exp note; do
  case "$st" in PASS) c="$GREEN" ;; FAIL) c="$RED" ;; *) c="$YEL" ;; esac
  if [ $VERBOSE -eq 1 ] || [ "$st" != "PASS" ]; then
    printf '%s%-6s%s %-12s %-66s %-5s %s %s\n' "$c" "$st" "$RST" "$mod" "${label:0:66}" "$got" "$exp" "${note:0:120}"
  fi
done
[ $VERBOSE -eq 0 ] && echo "${DIM}(passing rows hidden; use -v to show all)${RST}"
echo
TOTAL=$((PASS + FAIL))
printf 'Summary: %s%d passed%s, %s%d failed%s (%d skipped as failures, %d operations not covered), %d total\n' "$GREEN" "$PASS" "$RST" "$RED" "$FAIL" "$RST" "$SKIP" "$MISS" "$TOTAL"
if [ "$CLEANUP" = "1" ]; then
  DB_URL="${DATABASE_URL:-$(envval DATABASE_URL)}"
  DB_URL="${DB_URL%%\?*}"
  if ! command -v psql >/dev/null 2>&1 || [ -z "$DB_URL" ] || [ ! -f "$ROOT/scripts/purge_delete.sql" ]; then
    echo "${YEL}cleanup skipped: need psql, DATABASE_URL and scripts/purge_delete.sql${RST}"
  else
    echo "${DIM}cleaning up run $RUN_ID...${RST}"
    {
      cat <<SQL
create temp table t_users as select id from users where email ilike '%.${RUN_ID}@velvet-test.test';
create temp table t_creators as select id from creators where user_id in (select id from t_users) or handle in ('apitest_${RUN_ID}', 'apitest_c${RUN_ID}');
create temp table t_cats (key text);
create temp table t_brands as select id from brands where name = 'API Test Brand ${RUN_ID}';
create temp table t_pages as select id from brand_pages where slug = 'api-test-${RUN_ID}';
create temp table t_campaigns as select id from campaigns where title like '% ${RUN_ID}' or brand_id in (select id from t_brands) or page_id in (select id from t_pages);
create temp table t_apps as select id from applications where campaign_id in (select id from t_campaigns) or creator_id in (select id from t_creators);
delete from campaign_requests where brief like '%${RUN_ID}%';
SQL
      cat "$ROOT/scripts/purge_delete.sql"
      cat <<SQL
delete from user_roles where role_id in (select id from roles where key = 'apitest_${RUN_ID}');
delete from role_permissions where role_id in (select id from roles where key = 'apitest_${RUN_ID}');
delete from roles where key = 'apitest_${RUN_ID}';
SQL
    } | psql "$DB_URL" -q -1 -v ON_ERROR_STOP=1 >/dev/null && echo "${DIM}cleanup done${RST}" || echo "${RED}cleanup failed for run $RUN_ID${RST}"
  fi
fi
[ "$FAIL" -eq 0 ] || exit 1
exit 0
