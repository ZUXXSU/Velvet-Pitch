import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:in_app_purchase/in_app_purchase.dart';

import '../models/models.dart';
import '../network/api_exception.dart';
import '../providers/repository_providers.dart';
import '../repositories/repositories.dart';

class PurchaseItem {
  final String? appleProductId;
  final String? googleProductId;
  final bool subscription;
  final String name;
  const PurchaseItem({this.appleProductId, this.googleProductId, this.subscription = false, required this.name});

  factory PurchaseItem.pack(GemPack p) => PurchaseItem(appleProductId: p.appleProductId, googleProductId: p.googleProductId, name: p.name);

  factory PurchaseItem.plan(Plan plan, PlanPrice price) => PurchaseItem(
    appleProductId: price.appleProductId,
    googleProductId: price.googleProductId,
    subscription: true,
    name: '${plan.name} ${periodLabel(price.period)}',
  );
}

class PurchaseCanceled implements Exception {
  const PurchaseCanceled();
}

abstract class PurchaseService {
  String get channel;
  bool get available;
  Future<StoreOrder> buy(PurchaseItem item);
  Future<void> restore() async {}
  void dispose() {}

  String? productIdFor(PurchaseItem item) => switch (channel) {
    'ios_iap' => item.appleProductId,
    'android_play' => item.googleProductId,
    _ => null,
  };
}

String storeChannelFor(TargetPlatform p) => switch (p) {
  TargetPlatform.iOS || TargetPlatform.macOS => 'ios_iap',
  TargetPlatform.android => 'android_play',
  _ => 'web',
};

Future<StoreOrder> verifyReceipt(StoreRepository repo, IapReceipt r) => r.platform == 'ios_iap'
    ? repo.verifyApple(productId: r.productId, signedTransaction: r.signedTransaction, receiptData: r.receiptData)
    : repo.verifyGoogle(productId: r.productId, purchaseToken: r.purchaseToken ?? '', kind: r.kind);

class StorePurchaseService extends PurchaseService {
  StorePurchaseService(this._repo, this.channel, {InAppPurchase? iap}) : _iap = iap ?? InAppPurchase.instance {
    _sub = _iap.purchaseStream.listen(_onPurchases, onError: (Object e) => _failAll(e));
  }

  final StoreRepository _repo;
  final InAppPurchase _iap;
  late final StreamSubscription<List<PurchaseDetails>> _sub;
  final Map<String, Completer<StoreOrder>> _pending = {};
  final Map<String, bool> _kinds = {};

  @override
  final String channel;

  @override
  bool get available => channel != 'web';

  @override
  Future<StoreOrder> buy(PurchaseItem item) async {
    final id = productIdFor(item);
    if (id == null) {
      throw const ApiException(status: 422, code: 'NOT_IN_STORE', message: 'This item is not available in the app store yet.');
    }
    if (!await _iap.isAvailable()) {
      throw const ApiException(status: 503, code: 'STORE_UNAVAILABLE', message: 'The store is not available right now.');
    }
    final res = await _iap.queryProductDetails({id});
    if (res.productDetails.isEmpty) {
      throw const ApiException(status: 404, code: 'NOT_IN_STORE', message: 'This item is not available in the app store yet.');
    }
    final done = Completer<StoreOrder>();
    _pending[id] = done;
    _kinds[id] = item.subscription;
    final param = PurchaseParam(productDetails: res.productDetails.first);
    final started = item.subscription
        ? await _iap.buyNonConsumable(purchaseParam: param)
        : await _iap.buyConsumable(purchaseParam: param, autoConsume: false);
    if (!started) {
      _pending.remove(id);
      throw const PurchaseCanceled();
    }
    return done.future;
  }

  @override
  Future<void> restore() => _iap.restorePurchases();

  Future<void> _onPurchases(List<PurchaseDetails> list) async {
    for (final p in list) {
      final waiter = _pending[p.productID];
      switch (p.status) {
        case PurchaseStatus.pending:
          continue;
        case PurchaseStatus.canceled:
          _pending.remove(p.productID);
          waiter?.completeError(const PurchaseCanceled());
          if (p.pendingCompletePurchase) await _iap.completePurchase(p);
        case PurchaseStatus.error:
          _pending.remove(p.productID);
          waiter?.completeError(
            ApiException(status: 400, code: 'PURCHASE_FAILED', message: p.error?.message ?? 'The purchase did not go through.'),
          );
          if (p.pendingCompletePurchase) await _iap.completePurchase(p);
        case PurchaseStatus.purchased || PurchaseStatus.restored:
          try {
            final server = p.verificationData.serverVerificationData;
            final order = await verifyReceipt(
              _repo,
              IapReceipt(
                productId: p.productID,
                platform: channel,
                signedTransaction: channel == 'ios_iap' ? server : null,
                receiptData: channel == 'ios_iap' ? p.verificationData.localVerificationData : null,
                purchaseToken: channel == 'android_play' ? server : null,
                kind: (_kinds[p.productID] ?? false) ? 'subscription' : 'product',
              ),
            );
            if (channel == 'ios_iap' && p.pendingCompletePurchase) await _iap.completePurchase(p);
            _pending.remove(p.productID);
            waiter?.complete(order);
          } catch (e) {
            _pending.remove(p.productID);
            waiter?.completeError(e);
          }
      }
    }
  }

  void _failAll(Object e) {
    for (final c in _pending.values) {
      if (!c.isCompleted) c.completeError(e);
    }
    _pending.clear();
  }

  @override
  void dispose() => _sub.cancel();
}

class MockPurchaseService extends PurchaseService {
  MockPurchaseService(this._repo, this.channel);
  final StoreRepository _repo;
  int _seq = 0;

  @override
  final String channel;

  @override
  bool get available => channel != 'web';

  @override
  Future<StoreOrder> buy(PurchaseItem item) async {
    final id = productIdFor(item);
    if (id == null) {
      throw const ApiException(status: 422, code: 'NOT_IN_STORE', message: 'This item is not available in the app store yet.');
    }
    return verifyReceipt(
      _repo,
      IapReceipt(
        productId: id,
        platform: channel,
        signedTransaction: 'mock-jws-${_seq++}',
        purchaseToken: 'mock-token-${_seq++}',
        kind: item.subscription ? 'subscription' : 'product',
      ),
    );
  }
}

class UnsupportedPurchaseService extends PurchaseService {
  @override
  String get channel => 'web';

  @override
  bool get available => false;

  @override
  Future<StoreOrder> buy(PurchaseItem item) async => throw const ApiException(
    status: 422,
    code: 'USE_STORE_BILLING',
    message: 'Buy gems and plans in the Velvet Pitch iOS or Android app.',
  );
}

final purchaseChannelProvider = Provider<String>((ref) => storeChannelFor(defaultTargetPlatform));

final purchaseServiceProvider = Provider<PurchaseService>((ref) {
  final repo = ref.watch(storeRepositoryProvider);
  final channel = ref.watch(purchaseChannelProvider);
  final PurchaseService s = ref.watch(useMockProvider)
      ? MockPurchaseService(repo, channel == 'web' ? 'ios_iap' : channel)
      : (channel == 'web' ? UnsupportedPurchaseService() : StorePurchaseService(repo, channel));
  ref.onDispose(s.dispose);
  return s;
});
