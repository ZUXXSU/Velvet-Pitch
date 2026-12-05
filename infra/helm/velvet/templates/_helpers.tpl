{{- define "velvet.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "velvet.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- $name := default .Chart.Name .Values.nameOverride -}}
{{- if contains $name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}
{{- end -}}

{{- define "velvet.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "velvet.labels" -}}
helm.sh/chart: {{ include "velvet.chart" . }}
app.kubernetes.io/name: {{ include "velvet.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ (default .Chart.AppVersion .Values.global.image.tag) | trunc 63 | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/part-of: velvet
{{- end -}}

{{- define "velvet.selectorLabels" -}}
app.kubernetes.io/name: {{ include "velvet.name" .root }}
app.kubernetes.io/instance: {{ .root.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end -}}

{{- define "velvet.image" -}}
{{- $reg := required "global.image.registry is required" .root.Values.global.image.registry -}}
{{- $tag := default .root.Chart.AppVersion .root.Values.global.image.tag -}}
{{- printf "%s/%s:%s" (trimSuffix "/" $reg) .name $tag -}}
{{- end -}}

{{- define "velvet.serviceAccountName" -}}
{{- if .Values.serviceAccount.create -}}
{{- default (include "velvet.fullname" .) .Values.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.serviceAccount.name -}}
{{- end -}}
{{- end -}}

{{- define "velvet.secretEnv" -}}
{{- $secret := .Values.secretEnv.existingSecret -}}
{{- range .Values.secretEnv.keys }}
- name: {{ . }}
  valueFrom:
    secretKeyRef:
      name: {{ $secret }}
      key: {{ . }}
{{- end }}
{{- range .Values.secretEnv.optionalKeys }}
- name: {{ . }}
  valueFrom:
    secretKeyRef:
      name: {{ $secret }}
      key: {{ . }}
      optional: true
{{- end }}
{{- end -}}

{{- define "velvet.inlineEnv" -}}
{{- range $k, $v := . }}
- name: {{ $k }}
  value: {{ $v | toString | quote }}
{{- end }}
{{- end -}}

{{- define "velvet.writableVolumes" -}}
{{- range $i, $p := . }}
- name: writable-{{ $i }}
  emptyDir: {}
{{- end }}
{{- end -}}

{{- define "velvet.writableMounts" -}}
{{- range $i, $p := . }}
- name: writable-{{ $i }}
  mountPath: {{ $p }}
{{- end }}
{{- end -}}

{{- define "velvet.httpProbe" -}}
httpGet:
  path: {{ .probe.path }}
  port: {{ .port }}
periodSeconds: {{ .probe.periodSeconds }}
failureThreshold: {{ .probe.failureThreshold }}
timeoutSeconds: 5
{{- end -}}

{{- define "velvet.deployment" -}}
{{- $root := .root -}}
{{- $cfg := .cfg -}}
{{- $component := .component -}}
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ include "velvet.fullname" $root }}-{{ $component }}
  labels:
    {{- include "velvet.labels" $root | nindent 4 }}
    app.kubernetes.io/component: {{ $component }}
spec:
  {{- if not $cfg.hpa.enabled }}
  replicas: {{ $cfg.replicas }}
  {{- end }}
  revisionHistoryLimit: 5
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  selector:
    matchLabels:
      {{- include "velvet.selectorLabels" (dict "root" $root "component" $component) | nindent 6 }}
  template:
    metadata:
      labels:
        {{- include "velvet.selectorLabels" (dict "root" $root "component" $component) | nindent 8 }}
        {{- with $root.Values.podLabels }}
        {{- toYaml . | nindent 8 }}
        {{- end }}
      annotations:
        checksum/env: {{ include (print $root.Template.BasePath "/configmap-env.yaml") $root | sha256sum }}
        {{- with $root.Values.podAnnotations }}
        {{- toYaml . | nindent 8 }}
        {{- end }}
    spec:
      serviceAccountName: {{ include "velvet.serviceAccountName" $root }}
      automountServiceAccountToken: {{ $root.Values.serviceAccount.automountToken }}
      {{- with $root.Values.global.imagePullSecrets }}
      imagePullSecrets:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      securityContext:
        {{- toYaml $root.Values.podSecurityContext | nindent 8 }}
      {{- with $cfg.terminationGracePeriodSeconds }}
      terminationGracePeriodSeconds: {{ . }}
      {{- end }}
      containers:
        - name: {{ $component }}
          image: {{ include "velvet.image" (dict "root" $root "name" $cfg.image) }}
          imagePullPolicy: {{ $root.Values.global.image.pullPolicy }}
          securityContext:
            {{- toYaml $root.Values.containerSecurityContext | nindent 12 }}
          {{- if $cfg.port }}
          ports:
            - name: http
              containerPort: {{ $cfg.port }}
              protocol: TCP
          {{- end }}
          envFrom:
            - configMapRef:
                name: {{ include "velvet.fullname" $root }}-env
          env:
            - name: OTEL_SERVICE_NAME
              value: {{ .otelName | quote }}
            {{- if $cfg.port }}
            - name: PORT
              value: {{ $cfg.port | toString | quote }}
            {{- end }}
            {{- include "velvet.secretEnv" $root | nindent 12 }}
            {{- include "velvet.inlineEnv" $cfg.extraEnv | nindent 12 }}
          {{- with $cfg.probes }}
          startupProbe:
            {{- include "velvet.httpProbe" (dict "probe" .startup "port" "http") | nindent 12 }}
          livenessProbe:
            {{- include "velvet.httpProbe" (dict "probe" .liveness "port" "http") | nindent 12 }}
          readinessProbe:
            {{- include "velvet.httpProbe" (dict "probe" .readiness "port" "http") | nindent 12 }}
          {{- end }}
          resources:
            {{- toYaml $cfg.resources | nindent 12 }}
          volumeMounts:
            {{- include "velvet.writableMounts" $cfg.writablePaths | nindent 12 }}
      volumes:
        {{- include "velvet.writableVolumes" $cfg.writablePaths | nindent 8 }}
      {{- with $cfg.nodeSelector }}
      nodeSelector:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      {{- with $cfg.tolerations }}
      tolerations:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      {{- with $cfg.affinity }}
      affinity:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      {{- if $cfg.topologySpreadConstraints }}
      topologySpreadConstraints:
        {{- toYaml $cfg.topologySpreadConstraints | nindent 8 }}
      {{- else }}
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels:
              {{- include "velvet.selectorLabels" (dict "root" $root "component" $component) | nindent 14 }}
      {{- end }}
{{- end -}}
