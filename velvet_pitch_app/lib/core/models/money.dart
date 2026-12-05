import 'json.dart';

class CreditEntry {
  final String id;
  final int delta;
  final String reason;
  final String label;
  final DateTime? at;
  const CreditEntry({required this.id, required this.delta, required this.reason, required this.label, this.at});
  factory CreditEntry.fromJson(Json j) =>
      CreditEntry(id: jStr(j, 'id'), delta: jInt(j, 'delta'), reason: jStr(j, 'reason'), label: jStr(j, 'label'), at: jDate(j, 'at'));
  Json toJson() => compact({'id': id, 'delta': delta, 'reason': reason, 'label': label, 'at': tsOut(at)});
}

class Credits {
  final int balance;
  final int monthlyFree;
  final int usedThisMonth;
  final DateTime? resetsOn;
  final List<CreditEntry> history;
  const Credits({required this.balance, required this.monthlyFree, required this.usedThisMonth, this.resetsOn, this.history = const []});
  factory Credits.fromJson(Json j) => Credits(
    balance: jInt(j, 'balance'),
    monthlyFree: jInt(j, 'monthlyFree', 100),
    usedThisMonth: jInt(j, 'usedThisMonth'),
    resetsOn: jDate(j, 'resetsOn'),
    history: jList(j, 'history', CreditEntry.fromJson),
  );
  Json toJson() => compact({
    'balance': balance,
    'monthlyFree': monthlyFree,
    'usedThisMonth': usedThisMonth,
    'resetsOn': dayOut(resetsOn),
    'history': history.map((e) => e.toJson()).toList(),
  });
}

class Payout {
  final String id;
  final String campaignId;
  final String campaignTitle;
  final int grossPaise;
  final int commissionPaise;
  final int tdsPaise;
  final int netPaise;
  final String status;
  final DateTime? expectedAt;
  final DateTime? paidAt;
  final String? utr;
  const Payout({
    required this.id,
    required this.campaignId,
    required this.campaignTitle,
    required this.grossPaise,
    this.commissionPaise = 0,
    this.tdsPaise = 0,
    required this.netPaise,
    required this.status,
    this.expectedAt,
    this.paidAt,
    this.utr,
  });
  factory Payout.fromJson(Json j) => Payout(
    id: jStr(j, 'id'),
    campaignId: jStr(j, 'campaignId'),
    campaignTitle: jStr(j, 'campaignTitle'),
    grossPaise: jInt(j, 'grossPaise'),
    commissionPaise: jInt(j, 'commissionPaise'),
    tdsPaise: jInt(j, 'tdsPaise'),
    netPaise: jInt(j, 'netPaise'),
    status: jStr(j, 'status', 'queued'),
    expectedAt: jDate(j, 'expectedAt'),
    paidAt: jDate(j, 'paidAt'),
    utr: jStrN(j, 'utr'),
  );
  Json toJson() => compact({
    'id': id,
    'campaignId': campaignId,
    'campaignTitle': campaignTitle,
    'grossPaise': grossPaise,
    'commissionPaise': commissionPaise,
    'tdsPaise': tdsPaise,
    'netPaise': netPaise,
    'status': status,
    'expectedAt': tsOut(expectedAt),
    'paidAt': tsOut(paidAt),
    'utr': utr,
  });
}

class PayoutSummary {
  final int lifetimeEarningsPaise;
  final int pendingPaise;
  final int thisMonthPaise;
  final int avgCycleDays;
  const PayoutSummary({
    required this.lifetimeEarningsPaise,
    required this.pendingPaise,
    required this.thisMonthPaise,
    required this.avgCycleDays,
  });
  factory PayoutSummary.fromJson(Json j) => PayoutSummary(
    lifetimeEarningsPaise: jInt(j, 'lifetimeEarningsPaise'),
    pendingPaise: jInt(j, 'pendingPaise'),
    thisMonthPaise: jInt(j, 'thisMonthPaise'),
    avgCycleDays: jInt(j, 'avgCycleDays'),
  );
  Json toJson() => {
    'lifetimeEarningsPaise': lifetimeEarningsPaise,
    'pendingPaise': pendingPaise,
    'thisMonthPaise': thisMonthPaise,
    'avgCycleDays': avgCycleDays,
  };
}

class Payouts {
  final PayoutSummary summary;
  final List<Payout> upcoming;
  final List<Payout> history;
  const Payouts({required this.summary, this.upcoming = const [], this.history = const []});
  factory Payouts.fromJson(Json j) => Payouts(
    summary: PayoutSummary.fromJson(jObj(j, 'summary') ?? const {}),
    upcoming: jList(j, 'upcoming', Payout.fromJson),
    history: jList(j, 'history', Payout.fromJson),
  );
  Json toJson() => {
    'summary': summary.toJson(),
    'upcoming': upcoming.map((e) => e.toJson()).toList(),
    'history': history.map((e) => e.toJson()).toList(),
  };
}

class Invoice {
  final String id;
  final String number;
  final String brandName;
  final String? campaignId;
  final DateTime? issuedAt;
  final int amountPaise;
  final int gstPaise;
  final int totalPaise;
  final String status;
  final String? pdfUrl;
  const Invoice({
    required this.id,
    required this.number,
    required this.brandName,
    this.campaignId,
    this.issuedAt,
    required this.amountPaise,
    required this.gstPaise,
    required this.totalPaise,
    required this.status,
    this.pdfUrl,
  });
  factory Invoice.fromJson(Json j) => Invoice(
    id: jStr(j, 'id'),
    number: jStr(j, 'number'),
    brandName: jStr(j, 'brandName'),
    campaignId: jStrN(j, 'campaignId'),
    issuedAt: jDate(j, 'issuedAt'),
    amountPaise: jInt(j, 'amountPaise'),
    gstPaise: jInt(j, 'gstPaise'),
    totalPaise: jInt(j, 'totalPaise'),
    status: jStr(j, 'status', 'draft'),
    pdfUrl: jStrN(j, 'pdfUrl'),
  );
  Json toJson() => compact({
    'id': id,
    'number': number,
    'brandName': brandName,
    'campaignId': campaignId,
    'issuedAt': tsOut(issuedAt),
    'amountPaise': amountPaise,
    'gstPaise': gstPaise,
    'totalPaise': totalPaise,
    'status': status,
    'pdfUrl': pdfUrl,
  });
}

class InvoiceDraft {
  final String brandName;
  final String? campaignId;
  final int amountPaise;
  final bool applyGst;
  final String? description;
  const InvoiceDraft({required this.brandName, this.campaignId, required this.amountPaise, this.applyGst = true, this.description});
  Json toJson() => compact({
    'brandName': brandName,
    'campaignId': campaignId,
    'items': [
      {
        'description': (description == null || description!.trim().isEmpty) ? 'Content creation services' : description!.trim(),
        'amountPaise': amountPaise,
      },
    ],
    'applyGst': applyGst,
  });
}

class BillingSummary {
  final int spendMtdPaise;
  final int outstandingPaise;
  final int paidLifetimePaise;
  final DateTime? lastPaymentAt;
  const BillingSummary({this.spendMtdPaise = 0, this.outstandingPaise = 0, this.paidLifetimePaise = 0, this.lastPaymentAt});
  factory BillingSummary.fromJson(Json j) => BillingSummary(
    spendMtdPaise: jInt(j, 'paidThisMonthPaise', jInt(j, 'spendMtdPaise')),
    outstandingPaise: jInt(j, 'outstandingPaise'),
    paidLifetimePaise: jInt(j, 'paidLifetimePaise'),
    lastPaymentAt: jDate(jObj(j, 'lastPayment') ?? const {}, 'paidAt') ?? jDate(j, 'lastPaymentAt'),
  );
  Json toJson() => compact({
    'spendMtdPaise': spendMtdPaise,
    'outstandingPaise': outstandingPaise,
    'paidLifetimePaise': paidLifetimePaise,
    'lastPaymentAt': tsOut(lastPaymentAt),
  });
}
