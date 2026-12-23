using System;
using System.Collections.Generic;
using System.Drawing;
using Grasshopper.Kernel;
using Grasshopper.Kernel.Data;
using Grasshopper.Kernel.Parameters;
using Grasshopper.Kernel.Types;
using Rhino.Geometry;
using Selva.Drawing.Model;
using Selva.Drawing.Model.Elements;
using Selva.Drawing.Model.Layout;
using ModelBoundingBox = Selva.Drawing.Model.Geometry.BoundingBox;
using DrawTransform = Selva.Drawing.Model.Geometry.Transform;
using Selva.GH.Properties;
using Selva.Drawing.RhinoInterop;

namespace Selva.GH.Features.Drawing.Components;

// Wraps drawing elements into a Section for GH_Document. GH_Document drives pagination and
// global token resolution, so page numbering stays correct across multi-section documents.
//
// Arrange modes: Auto (default) keeps each tree branch as one unit, strips its world offset,
// and flows branches centred down the page. Grid packs branches into a fit-to-page grid.
// Manual keeps raw Rhino world coordinates; overlap/outside-margin warnings apply only here.
//
// Preview tiles this section's own pages, so {page}/{pages} reflect section-local counts —
// the real document-wide page count isn't known until GH_Document runs.
public class GH_Page : GH_Component
{
    private List<Page> _previewPages;
    private List<DrawElement> _previewContents;
    private BoundingBox _clippingBox = BoundingBox.Empty;

    private const double TileGapMm = 20.0;

    public GH_Page()
        : base("Page", "Page",
            "Places drawing elements on one or more pages of a Document",
            "Selva", "Drawing")
    {
    }

    protected override Bitmap Icon => Resources.Page;
    public override GH_Exposure Exposure => GH_Exposure.primary;
    public override Guid ComponentGuid => new Guid("AA5EAA20-2AD8-4ECE-8DA5-BB275BF36456");

    public override bool IsPreviewCapable => true;
    public override BoundingBox ClippingBox => _clippingBox;

    public override void ClearData()
    {
        base.ClearData();
        _previewPages = null;
        _previewContents = null;
        _clippingBox = BoundingBox.Empty;
    }

    protected override void RegisterInputParams(GH_InputParamManager pManager)
    {
        pManager.AddGenericParameter("Drawings", "Dwg", "Drawing elements. Each branch stays together, e.g. a drawing and its dimensions.", GH_ParamAccess.tree);
        pManager.AddTextParameter("Title", "T", "Fills the {section} token and titles the output pages", GH_ParamAccess.item, string.Empty);
        pManager.AddGenericParameter("Override", "O", "From Layout Override. Empty inherits the Document's layout.", GH_ParamAccess.item);
        pManager.AddBooleanParameter("Keep Together", "KT", "Keeps all content on one page even if it overflows", GH_ParamAccess.item, false);
        pManager.AddIntegerParameter("Arrange", "Ar", "Auto: branches flow centred down the page. Grid: branches pack into a grid that fits the page. Manual: keeps Rhino world coordinates.", GH_ParamAccess.item, 0);
        pManager.AddNumberParameter("Spacing", "Sp", "Gap between branches in mm (Auto and Grid)", GH_ParamAccess.item, 5.0);

        pManager[1].Optional = true;
        pManager[2].Optional = true;
        pManager[3].Optional = true;
        pManager[4].Optional = true;
        pManager[5].Optional = true;

        if (pManager[4] is Param_Integer arrange)
        {
            arrange.AddNamedValue("Auto", 0);
            arrange.AddNamedValue("Grid", 1);
            arrange.AddNamedValue("Manual", 2);
        }
    }

    protected override void RegisterOutputParams(GH_OutputParamManager pManager)
    {
        pManager.AddGenericParameter("Page", "P", "Wire into a Document's Pages", GH_ParamAccess.item);
    }

    protected override void SolveInstance(IGH_DataAccess DA)
    {
        var title = string.Empty;
        IGH_Goo overrideGoo = null;
        var keepTogether = false;
        var arrangeMode = 0;
        var spacing = 5.0;

        if (!DA.GetDataTree<IGH_Goo>(0, out GH_Structure<IGH_Goo> tree)) tree = new GH_Structure<IGH_Goo>();
        DA.GetData(1, ref title);
        DA.GetData(2, ref overrideGoo);
        DA.GetData(3, ref keepTogether);
        DA.GetData(4, ref arrangeMode);
        DA.GetData(5, ref spacing);

        var overrides = Unwrap(overrideGoo) as LayoutOverride;
        if (overrideGoo != null && overrides == null)
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning,
                "Override is not a Layout Override and is ignored.");
        }

        WarnIfChromeHasOrigin(overrides?.Header, "Header");
        WarnIfChromeHasOrigin(overrides?.Footer, "Footer");

        var branches = BuildBranchUnits(tree, out var skipped);
        if (skipped > 0)
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning,
                $"Skipped {skipped} input(s) that are not drawing elements");

        if (branches.Count == 0)
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, "No content provided");
            return;
        }

        spacing = Math.Max(0, spacing);
        DrawElement content = arrangeMode switch
        {
            2 => ComposeManual(branches, overrides),     // raw world coords (legacy behaviour)
            1 => ComposeGrid(branches, spacing),         // fit-to-page grid
            _ => ComposeAuto(branches, spacing),         // centred vertical flow (default)
        };

        var section = new Section
        {
            Content = content,
            Title = title,
            PaperSize = overrides?.PaperSize,
            Margins = overrides?.Margins,
            Header = overrides?.Header,
            Footer = overrides?.Footer,
            HeaderHeight = overrides?.HeaderHeight,
            FooterHeight = overrides?.FooterHeight,
            HeaderAlign = overrides?.HeaderAlign,
            FooterAlign = overrides?.FooterAlign,
            HeaderPlacement = overrides?.HeaderPlacement,
            FooterPlacement = overrides?.FooterPlacement,
            HeaderEdgeOffset = overrides?.HeaderEdgeOffset,
            FooterEdgeOffset = overrides?.FooterEdgeOffset,
            KeepTogether = keepTogether,
        };

        if (overrides != null)
        {
            EmitChromeReservationRemark(overrides);
        }

        // When the section feeds a Document, the Document previews the real pages (global
        // numbering, document chrome) at the same world origin — drawing both superimposes
        // two conflicting previews. Only preview dangling Page components.
        if (Params.Output[0].Recipients.Count == 0)
            BuildPreview(section);

        DA.SetData(0, section);
    }

    // One unit per branch. Single-element branch → that element; multi-element branch → a Group
    // preserving the children's relative world geometry so an annotation stays with its drawing.
    private static List<DrawElement> BuildBranchUnits(GH_Structure<IGH_Goo> tree, out int skipped)
    {
        skipped = 0;
        var units = new List<DrawElement>(tree.PathCount);
        foreach (var path in tree.Paths)
        {
            var branch = tree.get_Branch(path);
            var elems = new List<DrawElement>(branch.Count);
            foreach (var item in branch)
            {
                if (item is GH_ObjectWrapper wrap && wrap.Value is DrawElement de) elems.Add(de);
                else if (item is DrawElement direct) elems.Add(direct);
                else if (item != null) skipped++;
            }
            if (elems.Count == 0) continue;
            units.Add(elems.Count == 1 ? elems[0] : new GroupElement { Children = elems });
        }
        return units;
    }

    private static DrawElement ComposeAuto(List<DrawElement> branches, double spacing)
    {
        if (branches.Count == 1) return NormalizeToOrigin(branches[0]);

        var normalized = new List<DrawElement>(branches.Count);
        foreach (var b in branches) normalized.Add(NormalizeToOrigin(b));

        return new Stack
        {
            Children = normalized,
            Orientation = StackOrientation.Vertical,
            Spacing = spacing,
            CrossAlign = CrossAlign.Center,
        };
    }

    // Near-square grid of equal (star) tracks filling the page width; row count follows from
    // column count.
    private DrawElement ComposeGrid(List<DrawElement> branches, double spacing)
    {
        if (branches.Count == 1) return NormalizeToOrigin(branches[0]);

        var cols = (int)Math.Ceiling(Math.Sqrt(branches.Count));
        var rows = (int)Math.Ceiling(branches.Count / (double)cols);

        var colTracks = new GridLength[cols];
        for (var c = 0; c < cols; c++) colTracks[c] = GridLength.Star();
        var rowTracks = new GridLength[rows];
        for (var r = 0; r < rows; r++) rowTracks[r] = GridLength.Auto;

        var cells = new List<GridCell>(branches.Count);
        for (var i = 0; i < branches.Count; i++)
        {
            cells.Add(new GridCell
            {
                Row = i / cols,
                Column = i % cols,
                Content = NormalizeToOrigin(branches[i]),
            });
        }

        return new Grid
        {
            Columns = colTracks,
            Rows = rowTracks,
            Cells = cells,
            ColumnSpacing = spacing,
            RowSpacing = spacing,
        };
    }

    private DrawElement ComposeManual(List<DrawElement> branches, LayoutOverride overrides)
    {
        if (branches.Count > 1)
            WarnOnDirectMultiElementLayout(
                branches,
                overrides?.PaperSize ?? PaperSize.A4,
                overrides?.Margins ?? Margins.Uniform(10),
                paperKnown: overrides?.PaperSize != null);

        return branches.Count == 1 ? branches[0] : new GroupElement { Children = branches };
    }

    private static DrawElement NormalizeToOrigin(DrawElement element)
    {
        if (element == null) return null;
        var b = SafeBounds(element);
        if (b.IsEmpty) return element;
        if (Math.Abs(b.MinX) < 1e-9 && Math.Abs(b.MinY) < 1e-9) return element;
        return new GroupElement
        {
            Transform = DrawTransform.Translate(-b.MinX, -b.MinY),
            Children = new[] { element },
        };
    }

    private static object Unwrap(IGH_Goo goo) => goo switch
    {
        null => null,
        GH_ObjectWrapper wrap => wrap.Value,
        _ => goo,
    };

    private void EmitChromeReservationRemark(LayoutOverride overrides)
    {
        if (overrides.Header == null && overrides.Footer == null) return;
        var parts = new List<string>(2);
        if (overrides.Header != null) parts.Add($"Header {DescribeReservation(overrides.Header, overrides.HeaderHeight)}");
        if (overrides.Footer != null) parts.Add($"Footer {DescribeReservation(overrides.Footer, overrides.FooterHeight)}");
        AddRuntimeMessage(GH_RuntimeMessageLevel.Remark, string.Join(" · ", parts));
    }

    private static string DescribeReservation(DrawElement chrome, double? input)
    {
        if (input.HasValue && input.Value > 0) return $"{input.Value:0.##} mm (explicit)";
        if (input.HasValue && input.Value == 0) return "0 mm (no reservation)";
        var resolved = PaginationPass.ResolveLayout(chrome);
        var measured = PaginationPass.ResolveBandHeight(null, resolved);
        return $"{measured:0.##} mm (auto)";
    }

    private void WarnIfChromeHasOrigin(DrawElement element, string slot)
    {
        if (element == null) return;
        var prop = element.GetType().GetProperty("Origin");
        if (prop == null) return;
        var value = prop.GetValue(element);
        if (value == null) return;
        var x = (double)value.GetType().GetProperty("X").GetValue(value);
        var y = (double)value.GetType().GetProperty("Y").GetValue(value);
        if (Math.Abs(x) < 1e-9 && Math.Abs(y) < 1e-9) return;
        AddRuntimeMessage(GH_RuntimeMessageLevel.Warning,
            $"{slot} element's Origin ({x:0.##}, {y:0.##}) is ignored: it is placed in the {slot} band. Use {slot} Align to position it.");
    }

    // Multiple elements wired directly into Page become one Group at their raw world
    // coordinates, which pagination treats as an atomic block — overlaps or margin overruns
    // fail silently otherwise, so warn instead.
    private void WarnOnDirectMultiElementLayout(List<DrawElement> children, PaperSize paper, Margins margins, bool paperKnown)
    {
        var marginBox = new ModelBoundingBox(
            margins.Left,
            margins.Bottom,
            Math.Max(margins.Left, paper.WidthMm - margins.Right),
            Math.Max(margins.Bottom, paper.HeightMm - margins.Top));

        var bounds = new ModelBoundingBox[children.Count];
        for (var i = 0; i < children.Count; i++) bounds[i] = SafeBounds(children[i]);

        var overlaps = 0;
        for (var i = 0; i < bounds.Length; i++)
        {
            if (bounds[i].IsEmpty) continue;
            for (var j = i + 1; j < bounds.Length; j++)
            {
                if (bounds[j].IsEmpty) continue;
                if (BoxesOverlap(bounds[i], bounds[j])) overlaps++;
            }
        }
        if (overlaps > 0)
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning,
                $"{children.Count} elements keep their world positions and {overlaps} pair(s) overlap. Use Arrange Auto or Grid, or a Stack.");
        }

        var outside = 0;
        foreach (var b in bounds)
        {
            if (b.IsEmpty) continue;
            if (!BoxContains(marginBox, b)) outside++;
        }
        if (outside > 0)
        {
            // Without an override, actual paper comes from the Document downstream, so a hard
            // warning against assumed A4 would often be wrong either way.
            if (paperKnown)
                AddRuntimeMessage(GH_RuntimeMessageLevel.Warning,
                    $"{outside} element(s) extend outside the page's margin box and will be clipped. Use a Stack to flow content across pages.");
            else
                AddRuntimeMessage(GH_RuntimeMessageLevel.Remark,
                    $"{outside} element(s) extend outside an A4 margin box. The Document sets the actual paper size.");
        }
    }

    private static ModelBoundingBox SafeBounds(DrawElement element)
    {
        try { return element.ComputeBounds(); }
        catch { return ModelBoundingBox.Empty; }
    }

    private static bool BoxesOverlap(ModelBoundingBox a, ModelBoundingBox b) =>
        a.MinX < b.MaxX && a.MaxX > b.MinX && a.MinY < b.MaxY && a.MaxY > b.MinY;

    private static bool BoxContains(ModelBoundingBox outer, ModelBoundingBox inner) =>
        inner.MinX >= outer.MinX && inner.MaxX <= outer.MaxX &&
        inner.MinY >= outer.MinY && inner.MaxY <= outer.MaxY;

    // Paginates this section alone, with no document chrome, for a quick preview of the page
    // split — real header/footer and global page counts come from GH_Document.
    private void BuildPreview(Section section)
    {
        var paper = section.PaperSize ?? PaperSize.A4;
        var margins = section.Margins ?? Margins.Uniform(10);

        var layout = new DocumentLayout
        {
            Sections = new[] { section },
            PaperSize = paper,
            Margins = margins,
        };
        var pages = DocumentLayoutPass.Paginate(layout);

        // Appends across solve instances (list-matched inputs run one section per instance);
        // ClearData resets these lists before the next solve.
        _previewPages ??= new List<Page>();
        _previewContents ??= new List<DrawElement>();
        foreach (var p in pages)
        {
            _previewPages.Add(p);
            var resolved = LayoutPass.ResolvePage(p);
            _previewContents.Add(resolved?.Content);
        }
        _clippingBox = ComputeClippingBox(_previewPages);
    }

    public override void DrawViewportWires(IGH_PreviewArgs args)
    {
        if (Locked || Hidden || _previewPages == null || _previewPages.Count == 0) return;

        var paperColor = Attributes.Selected ? args.WireColour_Selected : Color.Black;
        var marginColor = Color.FromArgb(160, 160, 160);

        var xCursor = 0.0;
        for (var i = 0; i < _previewPages.Count; i++)
        {
            var page = _previewPages[i];
            var w = page.Size.WidthMm;
            var h = page.Size.HeightMm;

            var p0 = new Point3d(xCursor, 0, 0);
            var p1 = new Point3d(xCursor + w, 0, 0);
            var p2 = new Point3d(xCursor + w, h, 0);
            var p3 = new Point3d(xCursor, h, 0);
            args.Display.DrawPolyline(new Polyline(new[] { p0, p1, p2, p3, p0 }), paperColor, 2);

            var m = page.Margins;
            var minX = xCursor + m.Left;
            var minY = m.Bottom;
            var maxX = xCursor + w - m.Right;
            var maxY = h - m.Top;
            if (maxX > minX && maxY > minY)
            {
                var q0 = new Point3d(minX, minY, 0);
                var q1 = new Point3d(maxX, minY, 0);
                var q2 = new Point3d(maxX, maxY, 0);
                var q3 = new Point3d(minX, maxY, 0);
                args.Display.DrawDottedLine(q0, q1, marginColor);
                args.Display.DrawDottedLine(q1, q2, marginColor);
                args.Display.DrawDottedLine(q2, q3, marginColor);
                args.Display.DrawDottedLine(q3, q0, marginColor);
            }

            var labelHeight = Math.Max(2.5, Math.Min(w, h) * 0.012);
            var label = _previewPages.Count > 1
                ? $"{i + 1}/{_previewPages.Count} · {page.Size.Name ?? $"{w:0}×{h:0}mm"}"
                : page.Size.Name ?? $"{w:0}×{h:0}mm";
            var labelPlane = new Plane(new Point3d(xCursor, -labelHeight * 1.6, 0), Vector3d.XAxis, Vector3d.YAxis);
            args.Display.Draw3dText(label, marginColor, labelPlane, labelHeight, "Arial");

            var content = i < _previewContents.Count ? _previewContents[i] : null;
            if (content != null)
            {
                DrawElement tile = Math.Abs(xCursor) < 1e-9
                    ? content
                    : new GroupElement
                    {
                        Transform = Selva.Drawing.Model.Geometry.Transform.Translate(xCursor, 0),
                        Children = new[] { content },
                    };
                var visitor = new RhinoViewportVisitor(args.Display);
                visitor.Render(tile);
            }

            xCursor += w + TileGapMm;
        }
    }

    // Everything (wires, text, shaded fills) is drawn in the wires pass — repeating it in
    // the mesh pass doubled preview cost and composited transparent fills twice.
    public override void DrawViewportMeshes(IGH_PreviewArgs args) { }

    private static BoundingBox ComputeClippingBox(IReadOnlyList<Page> pages)
    {
        if (pages == null || pages.Count == 0) return BoundingBox.Empty;
        var xCursor = 0.0;
        var maxH = 0.0;
        foreach (var p in pages)
        {
            xCursor += p.Size.WidthMm + TileGapMm;
            if (p.Size.HeightMm > maxH) maxH = p.Size.HeightMm;
        }
        var totalWidth = Math.Max(0, xCursor - TileGapMm);
        var padY = Math.Max(2.5, Math.Min(totalWidth, maxH) * 0.02);
        return new BoundingBox(
            new Point3d(0, -padY * 2, 0),
            new Point3d(totalWidth, maxH, 0));
    }
}
