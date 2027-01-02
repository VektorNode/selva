namespace Selva.GH.Features.UIBuilder.Services;

/// <summary>The answer to one pick: picked with a summary, cancelled, or failed with a reason.</summary>
public sealed class GeometryPickOutcome
{
    private GeometryPickOutcome(PromptOutcome kind, string summary, string error)
    {
        Kind = kind;
        Summary = summary;
        Error = error;
    }

    public PromptOutcome Kind { get; }
    public string Summary { get; }
    public string Error { get; }

    public static GeometryPickOutcome Picked(string summary) =>
        new GeometryPickOutcome(PromptOutcome.Picked, summary, null);

    public static readonly GeometryPickOutcome Cancelled = new GeometryPickOutcome(PromptOutcome.Cancelled, null, null);

    public static GeometryPickOutcome Failed(string error) => new GeometryPickOutcome(PromptOutcome.Failed, null, error);
}
