import 'json.dart';

class CategoryOption {
  final String key;
  final String label;
  final String emoji;
  const CategoryOption({required this.key, required this.label, this.emoji = ''});
  factory CategoryOption.fromJson(Json j) => CategoryOption(key: jStr(j, 'key'), label: jStr(j, 'label'), emoji: jStr(j, 'emoji'));
  Json toJson() => {'key': key, 'label': label, 'emoji': emoji};
}

class TierOption {
  final String key;
  final String label;
  final int minFollowers;
  final int? maxFollowers;
  const TierOption({required this.key, required this.label, required this.minFollowers, this.maxFollowers});
  factory TierOption.fromJson(Json j) => TierOption(
    key: jStr(j, 'key'),
    label: jStr(j, 'label'),
    minFollowers: jInt(j, 'minFollowers'),
    maxFollowers: jIntN(j, 'maxFollowers'),
  );
  Json toJson() => compact({'key': key, 'label': label, 'minFollowers': minFollowers, 'maxFollowers': maxFollowers});

  String get range {
    String f(int v) => v >= 1000000
        ? '${v ~/ 1000000}M'
        : v >= 1000
        ? '${v ~/ 1000}K'
        : '$v';
    return maxFollowers == null ? '${f(minFollowers)}+' : '${f(minFollowers)}–${f(maxFollowers!)}';
  }
}

class LanguageOption {
  final String code;
  final String label;
  const LanguageOption({required this.code, required this.label});
  factory LanguageOption.fromJson(Json j) => LanguageOption(code: jStr(j, 'code'), label: jStr(j, 'label'));
  Json toJson() => {'code': code, 'label': label};
}

class CityOption {
  final String id;
  final String name;
  final String state;
  final int tier;
  const CityOption({required this.id, required this.name, required this.state, required this.tier});
  factory CityOption.fromJson(Json j) =>
      CityOption(id: jStr(j, 'id'), name: jStr(j, 'name'), state: jStr(j, 'state'), tier: jInt(j, 'tier', 1));
  Json toJson() => {'id': id, 'name': name, 'state': state, 'tier': tier};
}

class Lookups {
  final List<CategoryOption> categories;
  final List<TierOption> tiers;
  final List<LanguageOption> languages;
  final List<CityOption> cities;
  const Lookups({required this.categories, required this.tiers, required this.languages, required this.cities});

  factory Lookups.fromJson(Json j) => Lookups(
    categories: jList(j, 'categories', CategoryOption.fromJson),
    tiers: jList(j, 'tiers', TierOption.fromJson),
    languages: jList(j, 'languages', LanguageOption.fromJson),
    cities: jList(j, 'cities', CityOption.fromJson),
  );
  Json toJson() => {
    'categories': categories.map((e) => e.toJson()).toList(),
    'tiers': tiers.map((e) => e.toJson()).toList(),
    'languages': languages.map((e) => e.toJson()).toList(),
    'cities': cities.map((e) => e.toJson()).toList(),
  };

  String categoryLabel(String? key) => categories.where((c) => c.key == key).map((c) => c.label).firstOrNull ?? (key ?? '');
}
