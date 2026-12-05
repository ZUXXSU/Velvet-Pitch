String? webLinkToAppPath(Uri uri) {
  final path = uri.path.length > 1 && uri.path.endsWith('/') ? uri.path.substring(0, uri.path.length - 1) : uri.path;
  final q = uri.queryParameters;
  String enc(String v) => Uri.encodeComponent(v.trim());
  final handle = q['handle'];
  final slug = q['slug'];
  final id = q['id'];
  final thread = q['thread'] ?? q['id'];
  switch (path) {
    case '/c':
      return handle != null && handle.isNotEmpty ? '/c/${enc(handle.replaceFirst('@', '').toLowerCase())}' : null;
    case '/p':
      return slug != null && slug.isNotEmpty ? '/pages/${enc(slug)}' : null;
    case '/posts':
      return id != null && id.isNotEmpty ? '/posts/${enc(id)}' : null;
    case '/campaigns':
      return id != null && id.isNotEmpty ? '/campaigns/${enc(id)}' : null;
    case '/creator/campaigns':
      return id != null && id.isNotEmpty ? '/creator/campaigns/${enc(id)}' : null;
    case '/brand/campaigns':
      return id != null && id.isNotEmpty ? '/brand/campaigns/${enc(id)}' : null;
    case '/messages':
    case '/creator/messages':
      return thread != null && thread.isNotEmpty ? '/messages/${enc(thread)}' : (path == '/creator/messages' ? '/messages' : null);
  }
  return null;
}
