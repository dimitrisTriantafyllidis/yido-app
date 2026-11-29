using InvitationPlatform.Application.Common;

namespace InvitationPlatform.Application.Tests;

public class PiiMaskTests
{
    [Theory]
    [InlineData("maria.p@example.com", "m***@e***.com")]
    [InlineData("a@b.gr", "a***@b***.gr")]
    [InlineData("user@localhost", "u***@l***")]
    [InlineData("not-an-email", "***")]
    [InlineData("@example.com", "***")]
    [InlineData("", "")]
    [InlineData(null, "")]
    public void Email_IsMasked(string? input, string expected) =>
        Assert.Equal(expected, PiiMask.Email(input));

    [Theory]
    [InlineData("+30 694 123 4567", "***4567")]
    [InlineData("123", "***")]
    [InlineData(null, "")]
    public void Phone_KeepsLastFourDigits(string? input, string expected) =>
        Assert.Equal(expected, PiiMask.Phone(input));
}
