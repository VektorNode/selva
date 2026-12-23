using System;
using System.Collections.Generic;
using System.Drawing;
using Grasshopper.Kernel;
using Grasshopper.Kernel.Data;
using Grasshopper.Kernel.Parameters;
using Grasshopper.Kernel.Types;
using Selva.Drawing.Model.Layout;
using Selva.Drawing.Model.Style;
using Selva.GH.Features.Drawing.Params;
using Selva.GH.Properties;
using Selva.GH.Utilities;
using DrawColor = Selva.Drawing.Model.Style.Color;

namespace Selva.GH.Features.Drawing.Components;

// Body cells arrive as a data tree: one branch per row, each item in the branch a cell value.
public class GH_Table : SelvaZuiComponent
{
    public GH_Table()
        : base("Table", "Table",
            "Table with an optional header row. One branch per row.",
            "Selva", "Drawing")
    {
    }

    protected override Bitmap Icon => Resources.Table;
    public override GH_Exposure Exposure => GH_Exposure.quarternary;
    public override Guid ComponentGuid => new Guid("2CF47AC1-C52E-4E86-8495-30B86969232B");

    protected override IReadOnlyCollection<string> PrimaryInputs =>
        new[] { "Headers", "Rows", "Column Widths", "Default Style", "Border Style" };

    protected override void RegisterInputParams(GH_InputParamManager pManager)
    {
        pManager.AddTextParameter("Headers", "H", "Optional header row", GH_ParamAccess.list);
        pManager.AddTextParameter("Rows", "R", "Cell text, one branch per row", GH_ParamAccess.tree);
        pManager.AddNumberParameter("Column Widths", "CW", "One per column: >0 fixed mm, 0 fits content, <0 shares leftover width by weight. Empty gives equal widths.", GH_ParamAccess.list);
        pManager.AddNumberParameter("Row Height", "RH", "Row height in mm. 0 fits content.", GH_ParamAccess.item, 0.0);
        pManager.AddParameter(new Param_Stroke("Border", "B", "From Path Style. Empty draws 0.25 mm lines; set Border Style to None for no borders.", "Selva", "Layout", GH_ParamAccess.item));
        pManager.AddParameter(new Param_TextStyle("Default Style", "S", "Cell text style. Empty uses the default.", "Selva", "Layout", GH_ParamAccess.item));
        pManager.AddParameter(new Param_TextStyle("Header Style", "HS", "Header text style. Empty uses Default Style in bold.", "Selva", "Layout", GH_ParamAccess.item));
        pManager.AddColourParameter("Header Color", "HC", "Header row background. Empty draws none.", GH_ParamAccess.item);
        pManager.AddTextParameter("Column Align", "CA", "One per column: left, center or right (or l, c, r). Empty aligns left.", GH_ParamAccess.list);
        pManager.AddIntegerParameter("Border Style", "BS", "Which borders to draw", GH_ParamAccess.item, 0);
        pManager.AddColourParameter("Row Colors", "RC", "Row backgrounds, cycled: one color fills all rows, two alternate. Empty draws none.", GH_ParamAccess.list);

        pManager[0].Optional = true;
        pManager[2].Optional = true;
        pManager[3].Optional = true;
        pManager[4].Optional = true;
        pManager[5].Optional = true;
        pManager[6].Optional = true;
        pManager[7].Optional = true;
        pManager[8].Optional = true;
        pManager[9].Optional = true;
        pManager[10].Optional = true;

        if (pManager[9] is Param_Integer borderStyleParam)
        {
            borderStyleParam.AddNamedValue("All", 0);
            borderStyleParam.AddNamedValue("Horizontal", 1);
            borderStyleParam.AddNamedValue("Header", 2);
            borderStyleParam.AddNamedValue("Outer", 3);
            borderStyleParam.AddNamedValue("None", 4);
        }
    }

    protected override void RegisterOutputParams(GH_OutputParamManager pManager)
    {
        pManager.AddGenericParameter("Drawing", "Dwg", "Drawing element", GH_ParamAccess.item);
    }

    protected override void SolveInstance(IGH_DataAccess DA)
    {
        var headers = new List<string>();
        var columnSizes = new List<double>();
        var rowHeight = 0.0;
        Stroke border = null;
        TextStyle style = null;
        TextStyle headerStyle = null;
        System.Drawing.Color? headerColor = null;
        var alignTokens = new List<string>();
        var borderStyleIndex = 0;
        var rowColors = new List<System.Drawing.Color>();

        GetInputList(DA, "Headers", headers);
        if (!GetInputTree(DA, "Rows", out GH_Structure<GH_String> rowTree))
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, "No rows provided");
            return;
        }
        GetInputList(DA, "Column Widths", columnSizes);
        GetInput(DA, "Row Height", ref rowHeight);
        GetInput(DA, "Border", ref border);
        GetInput(DA, "Default Style", ref style);
        GetInput(DA, "Header Style", ref headerStyle);
        var headerColorValue = System.Drawing.Color.Empty;
        if (GetInput(DA, "Header Color", ref headerColorValue)) headerColor = headerColorValue;
        GetInputList(DA, "Column Align", alignTokens);
        GetInput(DA, "Border Style", ref borderStyleIndex);
        GetInputList(DA, "Row Colors", rowColors);

        Fill headerFill = headerColor.HasValue ? ToFill(headerColor.Value) : null;
        IReadOnlyList<Fill> rowStripeFills = null;
        if (rowColors.Count > 0)
        {
            var fills = new Fill[rowColors.Count];
            for (var i = 0; i < rowColors.Count; i++) fills[i] = ToFill(rowColors[i]);
            rowStripeFills = fills;
        }

        var bodyRows = new List<IReadOnlyList<TableCell>>(rowTree.PathCount);
        foreach (var path in rowTree.Paths)
        {
            var branch = rowTree.get_Branch(path);
            var row = new List<TableCell>(branch.Count);
            foreach (var item in branch)
            {
                var s = item is GH_String gs ? gs.Value : item?.ToString();
                row.Add(new TableCell { Text = s ?? string.Empty });
            }
            bodyRows.Add(row);
        }

        IReadOnlyList<TableCell> headerRow = null;
        if (headers.Count > 0)
        {
            var hCells = new TableCell[headers.Count];
            for (var i = 0; i < headers.Count; i++) hCells[i] = new TableCell { Text = headers[i] ?? "" };
            headerRow = hCells;
        }

        IReadOnlyList<TextAnchor> columnAlignments = null;
        if (alignTokens.Count > 0)
        {
            var anchors = new TextAnchor[alignTokens.Count];
            for (var i = 0; i < alignTokens.Count; i++) anchors[i] = ParseAnchor(alignTokens[i]);
            columnAlignments = anchors;
        }

        var resolvedBorderStyle = (TableBorderStyle)Math.Max(0, Math.Min(4, borderStyleIndex));

        IReadOnlyList<GridLength> columnWidths = columnSizes.Count > 0
            ? TrackSizes.FromNumbers(columnSizes)
            : null;

        WarnOnCountMismatch(headers, bodyRows, columnWidths, alignTokens);

        var table = new Table
        {
            Header = headerRow,
            Rows = bodyRows,
            ColumnWidths = columnWidths,
            ColumnAlignments = columnAlignments,
            RowHeight = rowHeight > 0 ? (double?)rowHeight : null,
            Border = border ?? new Stroke { Width = 0.25 },
            BorderStyle = resolvedBorderStyle,
            DefaultCellStyle = style ?? new TextStyle(),
            HeaderStyle = headerStyle,
            HeaderBackground = headerFill,
            RowStripeFills = rowStripeFills,
        };

        DA.SetData(0, table);
    }

    // Mismatched counts render with blank/ignored cells and no other signal — remark so
    // users see why columns look off.
    private void WarnOnCountMismatch(
        List<string> headers,
        List<IReadOnlyList<TableCell>> bodyRows,
        IReadOnlyList<GridLength> columnWidths,
        List<string> alignTokens)
    {
        var bodyColumns = 0;
        foreach (var row in bodyRows)
            if (row.Count > bodyColumns) bodyColumns = row.Count;
        if (bodyColumns == 0) return;

        if (headers.Count > 0 && headers.Count != bodyColumns)
            AddRuntimeMessage(GH_RuntimeMessageLevel.Remark,
                $"Headers has {headers.Count} item(s) but the widest body row has {bodyColumns}. Missing cells render blank.");
        if (columnWidths != null && columnWidths.Count != bodyColumns)
            AddRuntimeMessage(GH_RuntimeMessageLevel.Remark,
                $"Column Widths declares {columnWidths.Count} track(s) but the widest body row has {bodyColumns} column(s)");
        if (alignTokens.Count > 0 && alignTokens.Count < bodyColumns)
            AddRuntimeMessage(GH_RuntimeMessageLevel.Remark,
                $"Column Align has {alignTokens.Count} item(s) for {bodyColumns} column(s). Remaining columns align left.");
    }

    private static Fill ToFill(System.Drawing.Color c) => new Fill
    {
        Color = DrawColor.Rgb(c.R, c.G, c.B, c.A),
    };

    private static TextAnchor ParseAnchor(string token)
    {
        if (string.IsNullOrWhiteSpace(token)) return TextAnchor.Left;
        switch (token.Trim().ToLowerInvariant())
        {
            case "c":
            case "center":
            case "centre":
            case "middle":
            case "m":
                return TextAnchor.Center;
            case "r":
            case "right":
            case "end":
                return TextAnchor.Right;
            default:
                return TextAnchor.Left;
        }
    }

}
