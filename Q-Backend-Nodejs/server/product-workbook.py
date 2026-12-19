"""Read and write product and review imports using standard Excel Open XML parts."""
import base64
import io
import json
import posixpath
import re
import sys
import xml.etree.ElementTree as ET
from zipfile import BadZipFile, ZipFile, ZIP_DEFLATED

SHEET = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
DOC = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG = "http://schemas.openxmlformats.org/package/2006/relationships"
ET.register_namespace("r", DOC)
REVIEW_HEADERS = ["SKU", "Your Name", "Rating", "Review Title", "Review Description"]


def element(parent, tag, **attributes):
    return ET.SubElement(parent, tag, attributes)


def letter(n):
    return (letter((n - 1) // 26) if n > 26 else "") + chr(65 + (n - 1) % 26)


def worksheet(rows, wide=False):
    root = ET.Element("worksheet", xmlns=SHEET)
    cols = element(root, "cols")
    element(cols, "col", min="1", max="1" if wide else "21",
            width="110" if wide else "24", customWidth="1")
    data = element(root, "sheetData")
    for index, values in enumerate(rows, 1):
        row = element(data, "row", r=str(index))
        for col, value in enumerate(values, 1):
            if value is not None:
                cell = element(row, "c", r=letter(col) + str(index), t="inlineStr")
                element(element(cell, "is"), "t").text = value
    return root


def template(payload):
    from itertools import zip_longest
    mains = payload["mains"]
    lists = [[m["label"] for m in mains], [s["label"] for s in payload["series"]]]
    names = ["MainCategories", "ProductSeries"]
    for i, main in enumerate(mains, 1):
        lists.append([c["label"] for c in main["children"]])
        names.append("Children_" + str(i))
    sheets = [
        ("Products", worksheet([payload["headers"]])),
        ("Instructions", worksheet([[line] for line in payload["notes"]], wide=True)),
        ("Options", worksheet(zip_longest(*lists))),
    ]
    validations = element(sheets[0][1], "dataValidations", count="5")
    for col, formula in [("D", "MainCategories"), ("E", 'INDIRECT("Children_"&MATCH($D2,MainCategories,0))'),
                         ("F", "ProductSeries"), (letter(payload["headers"].index("Featured")+1), '"Yes,No"'), (letter(payload["headers"].index("Best seller")+1), '"Yes,No"')]:
        rule = element(validations, "dataValidation", type="list", allowBlank="1", showErrorMessage="1",
                       error="Choose a value from the list.", sqref=col+"2:"+col+"251")
        element(rule, "formula1").text = formula
    defs = ET.Element("definedNames")
    for i, (name, values) in enumerate(zip(names, lists), 1):
        col = letter(i)
        element(defs, "definedName", name=name).text = f"Options!${col}$1:${col}${max(1,len(values))}"
    return write_book(sheets, defs)


def review_template():
    notes = [
        "Enter one review per row on the Reviews sheet, starting in row 2. All five fields are required.",
        "Enter up to 250 reviews. Use an existing product SKU. Multiple reviews can use the same SKU.",
        "Choose a rating from 1 to 5 in half-star steps, such as 3.5 or 4. Use plain values, not formulas.",
        "Your Name allows 80 characters, Review Title 120 and Review Description 2,000.",
        "Select Customer Confirmed during upload only if every customer approved publication of their review.",
        "Select Verified Seller only if you checked the seller's identity for every product in the workbook.",
        "For a mixed file, leave the relevant box unchecked and add badges individually using Edit in Q-central.",
    ]
    sheet = worksheet([REVIEW_HEADERS])
    views = ET.Element("sheetViews")
    sheet.insert(0, views)
    element(element(views, "sheetView", workbookViewId="0"), "pane",
            ySplit="1", topLeftCell="A2", activePane="bottomLeft", state="frozen")
    cols = sheet.find("cols")
    cols.clear()
    for i, width in enumerate([24, 26, 14, 36, 62], 1):
        col = element(cols, "col", min=str(i), max=str(i), width=str(width), customWidth="1")
        if i != 3:
            col.set("style", "1")  # Keep leading zeros in SKUs and text fields.
    for cell in sheet.iter("c"):
        cell.set("s", "2")
    rule = element(element(sheet, "dataValidations", count="1"), "dataValidation",
                   type="list", showErrorMessage="1", errorStyle="stop", sqref="C2:C251",
                   error="Choose a rating from 1 to 5 in steps of 0.5.")
    element(rule, "formula1").text = '"1,1.5,2,2.5,3,3.5,4,4.5,5"'
    styles = ET.fromstring(f"""<styleSheet xmlns="{SHEET}">
      <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>
        <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
      <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
        <fill><patternFill patternType="solid"><fgColor rgb="FF20372B"/></patternFill></fill></fills>
      <borders count="1"><border/></borders>
      <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="3">
        <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
        <xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
        <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
      </cellXfs>
      <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    </styleSheet>""")
    return write_book([("Reviews", sheet), ("Instructions", worksheet([[n] for n in notes], wide=True))],
                      styles=styles)


def write_book(sheets, defs=None, styles=None):
    book = ET.Element("workbook", xmlns=SHEET)
    tabs = element(book, "sheets")
    if defs is not None:
        book.append(defs)
    rels = ET.Element("Relationships", xmlns=PKG)
    rootrels = ET.Element("Relationships", xmlns=PKG)
    element(rootrels, "Relationship", Id="book", Type=DOC+"/officeDocument", Target="xl/workbook.xml")
    types = ET.Element("Types", xmlns="http://schemas.openxmlformats.org/package/2006/content-types")
    element(types, "Default", Extension="rels", ContentType="application/vnd.openxmlformats-package.relationships+xml")
    mime = "application/vnd.openxmlformats-officedocument.spreadsheetml."
    element(types, "Override", PartName="/xl/workbook.xml", ContentType=mime+"sheet.main+xml")
    parts = {"[Content_Types].xml": types, "_rels/.rels": rootrels, "xl/workbook.xml": book,
             "xl/_rels/workbook.xml.rels": rels}
    if styles is not None:
        element(rels, "Relationship", Id="styles", Type=DOC+"/styles", Target="styles.xml")
        element(types, "Override", PartName="/xl/styles.xml", ContentType=mime+"styles+xml")
        parts["xl/styles.xml"] = styles
    for i, (name, sheet) in enumerate(sheets, 1):
        path = f"worksheets/sheet{i}.xml"
        tab = element(tabs, "sheet", name=name, sheetId=str(i), **{"{"+DOC+"}id": "r"+str(i)})
        if name == "Options":
            tab.set("state", "hidden")
        element(rels, "Relationship", Id="r"+str(i), Type=DOC+"/worksheet", Target=path)
        element(types, "Override", PartName="/xl/"+path, ContentType=mime+"worksheet+xml")
        parts["xl/"+path] = sheet
    buf = io.BytesIO()
    with ZipFile(buf, "w", ZIP_DEFLATED) as archive:
        for path, part in parts.items():
            archive.writestr(path, ET.tostring(part, encoding="utf-8", xml_declaration=True))
    return {"data": base64.b64encode(buf.getvalue()).decode()}


def read(payload, reviews=False):
    with ZipFile(io.BytesIO(base64.b64decode(payload["data"], validate=True))) as archive:
        if sum(entry.file_size for entry in archive.infolist()) > 24_000_000:
            raise ValueError("Workbook is too large.")
        def xml(path):
            return ET.fromstring(archive.read(path))
        tabs = xml("xl/workbook.xml").findall(".//{*}sheet")
        sheet_name = "Reviews" if reviews else "Products"
        tab = next((s for s in tabs if s.get("name") == sheet_name), None)
        if reviews and tab is None and len(tabs) == 1:
            tab = tabs[0]
        if tab is None:
            raise ValueError(f"Use the {sheet_name} sheet from the template.")
        relationships = xml("xl/_rels/workbook.xml.rels")
        def target(rel):
            name = rel.get("Target")
            return name.lstrip("/") if name.startswith("/") else posixpath.normpath(posixpath.join("xl", name))
        sheet_path = next(target(r) for r in relationships if r.get("Id") == tab.get("{"+DOC+"}id"))
        strings = []
        for rel in relationships:
            if rel.get("Type","").endswith("/sharedStrings"):
                strings = ["".join(t.text or "" for t in item.iterfind(".//{*}t")) for item in xml(target(rel))]
        worksheet_xml = xml(sheet_path)
        links = {}
        relpath = posixpath.join(posixpath.dirname(sheet_path), "_rels", posixpath.basename(sheet_path)+".rels")
        if not reviews and relpath in archive.namelist():
            external = {r.get("Id"):r.get("Target") for r in xml(relpath)
                        if r.get("TargetMode")=="External" and r.get("Type","").endswith("/hyperlink")}
            for cell_link in worksheet_xml.iterfind(".//{*}hyperlink"):
                address = cell_link.get("ref","")
                dest = external.get(cell_link.get("{"+DOC+"}id"))
                if re.fullmatch(r"[P-V][0-9]+",address) and dest:
                    links[address] = dest
        result = []
        for row in worksheet_xml.iterfind(".//{*}sheetData/{*}row"):
            number = int(row.get("r"))
            values = [""] * (len(REVIEW_HEADERS) if reviews else 22)
            for cell in row.findall("{*}c"):
                address = cell.get("r","")
                if reviews and not re.fullmatch(r"[A-E][0-9]+", address):
                    if any(cell.find("{*}"+tag) is not None for tag in ("v", "is", "f")):
                        raise ValueError(f"Row {number}: use only columns A to E from the review template.")
                    continue
                column = re.fullmatch(r"([A-V])[0-9]+",address)
                if column is None:
                    continue
                if cell.find("{*}f") is not None or cell.get("t") == "e" or (reviews and cell.get("t") in ("b", "d")):
                    raise ValueError(f"Cell {address}: enter a plain value.")
                value = cell.findtext("{*}v", "")
                if cell.get("t") == "s":
                    value = strings[int(value)]
                elif cell.get("t") == "inlineStr":
                    value = "".join(t.text or "" for t in cell.iterfind(".//{*}t"))
                if reviews and len(value) > 2000:
                    raise ValueError(f"Cell {address}: use at most 2,000 characters.")
                values[ord(column[1])-65] = links.get(address,value).strip()
            if any(values):
                result.append([number,values])
                if len(result)>251:
                    raise ValueError(f"Import up to 250 {sheet_name.lower()} at a time.")
        if reviews:
            def key(label):
                return re.sub(r"[\s_-]+", "", label.lower())
            if not result or result[0][0] != 1 or list(map(key, result[0][1])) != list(map(key, REVIEW_HEADERS)):
                raise ValueError("Use these headers in row 1: " + ", ".join(REVIEW_HEADERS) + ".")
            result.pop(0)
        return {"rows":result}


if __name__ == "__main__":
    try:
        payload = json.load(sys.stdin)
        operation = sys.argv[1]
        if operation == "review-template":
            result = review_template()
        elif operation == "template":
            result = template(payload)
        else:
            result = read(payload, reviews=operation == "read-reviews")
        print(json.dumps(result))
    except (BadZipFile, KeyError, IndexError, StopIteration, ET.ParseError):
        print(json.dumps({"error": "Choose a valid .xlsx workbook. Try downloading a fresh template."}))
    except (ValueError, TypeError, OSError, RuntimeError) as error:
        print(json.dumps({"error": str(error) or "Invalid workbook."}))
