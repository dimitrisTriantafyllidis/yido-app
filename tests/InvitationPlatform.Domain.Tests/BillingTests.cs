using InvitationPlatform.Domain.Catalog;

namespace InvitationPlatform.Domain.Tests;

public class BillingTests
{
    [Theory]
    [InlineData(49, 39.52, 9.48)]
    [InlineData(119, 95.97, 23.03)]
    [InlineData(199, 160.48, 38.52)]
    [InlineData(0, 0, 0)]
    public void SplitVat_AddsUpToTheCent(decimal gross, decimal net, decimal vat)
    {
        var split = Billing.SplitVat(gross, 0.24m);
        Assert.Equal((net, vat), split);
        Assert.Equal(gross, split.Net + split.Vat);
    }

    [Theory]
    [InlineData(119, 49, 70)]
    [InlineData(199, 119, 80)]
    [InlineData(119, 0, 119)]
    [InlineData(49, 60, 0)]
    public void UpgradePrice_IsTheDifference_NeverNegative(decimal price, decimal paid, decimal expected) =>
        Assert.Equal(expected, Billing.UpgradePrice(price, paid));

    [Theory]
    [InlineData("094014201", true)]
    [InlineData("094014202", false)]
    [InlineData("123456789", false)]
    [InlineData("000000000", false)]
    [InlineData("09401420", false)]
    [InlineData("EL0940142", false)]
    [InlineData(null, false)]
    public void Afm_CheckDigit(string? afm, bool valid) => Assert.Equal(valid, Billing.IsValidAfm(afm));
}
