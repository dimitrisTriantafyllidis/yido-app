namespace InvitationPlatform.Domain.Catalog;

/// <summary>Pure pricing, VAT and billing rules (backlog §2.3). No I/O, so they are easy to test.</summary>
public static class Billing
{
    /// <summary>Greece only at launch (decided 29/11/2026), so EU OSS VAT rules can wait.</summary>
    public const string OnlyCountry = "GR";

    public const decimal DefaultVatRate = 0.24m;

    /// <summary>
    /// Shown at checkout and stored word for word on the order. DRAFT: the lawyer still has to confirm it.
    /// A new wording applies to new orders only, because each order keeps the text it was shown.
    /// </summary>
    public const string WithdrawalWaiverText =
        "Ζητώ να ξεκινήσει αμέσως η παροχή της υπηρεσίας, πριν περάσουν οι 14 ημέρες υπαναχώρησης, και " +
        "αναγνωρίζω ότι χάνω το δικαίωμα υπαναχώρησης μόλις ενεργοποιηθεί πλήρως το πακέτο.";

    /// <summary>Prices include VAT. Net is rounded to cents and VAT is the rest, so they always add up.</summary>
    public static (decimal Net, decimal Vat) SplitVat(decimal grossAmount, decimal vatRate)
    {
        var net = Math.Round(grossAmount / (1 + vatRate), 2, MidpointRounding.AwayFromZero);
        return (net, grossAmount - net);
    }

    /// <summary>An upgrade costs the new price minus everything already paid for the event's package.</summary>
    public static decimal UpgradePrice(decimal newPrice, decimal alreadyPaid) =>
        Math.Max(0, newPrice - Math.Max(0, alreadyPaid));

    /// <summary>Greek tax number (ΑΦΜ): nine digits, the last one a check digit.</summary>
    public static bool IsValidAfm(string? afm)
    {
        if (afm is not { Length: 9 } || !afm.All(char.IsAsciiDigit) || afm == "000000000") return false;
        var sum = 0;
        for (var i = 0; i < 8; i++) sum += (afm[i] - '0') << (8 - i);
        return sum % 11 % 10 == afm[8] - '0';
    }
}
