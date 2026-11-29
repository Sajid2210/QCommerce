"""Read and write the product import template using standard Excel Open XML parts."""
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
    book = ET.Element("workbook", xmlns=SHEET)
    tabs = element(book, "sheets")
    defs = element(book, "definedNames")
    for i, (name, values) in enumerate(zip(names, lists), 1):
        col = letter(i)
        element(defs, "definedName", name=name).text = f"Options!${col}$1:${col}${max(1,len(values))}"
    rels = ET.Element("Relationships", xmlns=PKG)
    rootrels = ET.Element("Relationships", xmlns=PKG)
    element(rootrels, "Relationship", Id="book", Type=DOC+"/officeDocument", Target="xl/workbook.xml")
    types = ET.Element("Types", xmlns="http://schemas.openxmlformats.org/package/2006/content-types")
    element(types, "Default", Extension="rels", ContentType="application/vnd.openxmlformats-package.relationships+xml")
    mime = "application/vnd.openxmlformats-officedocument.spreadsheetml."
    element(types, "Override", PartName="/xl/workbook.xml", ContentType=mime+"sheet.main+xml")
    parts = {"[Content_Types].xml": types, "_rels/.rels": rootrels, "xl/workbook.xml": book,
             "xl/_rels/workbook.xml.rels": rels}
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


def read(payload):
    with ZipFile(io.BytesIO(base64.b64decode(payload["data"], validate=True))) as archive:
        if sum(entry.file_size for entry in archive.infolist()) > 24_000_000:
            raise ValueError("Workbook is too large.")
        def xml(path):
            return ET.fromstring(archive.read(path))
        tabs = xml("xl/workbook.xml").findall(".//{*}sheet")
        tab = next((s for s in tabs if s.get("name") == "Products"), None)
        if tab is None:
            raise ValueError("Use the Products sheet from the template.")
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
        if relpath in archive.namelist():
            external = {r.get("Id"):r.get("Target") for r in xml(relpath)
                        if r.get("TargetMode")=="External" and r.get("Type","").endswith("/hyperlink")}
            for cell_link in worksheet_xml.iterfind(".//{*}hyperlink"):
                address = cell_link.get("ref","")
                dest = external.get(cell_link.get("{"+DOC+"}id"))
                if re.fullmatch(r"[Q-V][0-9]+",address) and dest:
                    links[address] = dest
        result = []
        for row in worksheet_xml.iterfind(".//{*}sheetData/{*}row"):
            number = int(row.get("r"))
            values = [""] * 22
            for cell in row.findall("{*}c"):
                address = cell.get("r","")
                column = re.fullmatch(r"([A-V])[0-9]+",address)
                if column is None:
                    continue
                if cell.find("{*}f") is not None or cell.get("t") == "e":
                    raise ValueError(f"Cell {address}: enter a plain value.")
                value = cell.findtext("{*}v", "")
                if cell.get("t") == "s":
                    value = strings[int(value)]
                elif cell.get("t") == "inlineStr":
                    value = "".join(t.text or "" for t in cell.iterfind(".//{*}t"))
                values[ord(column[1])-65] = links.get(address,value).strip()
            if any(values):
                result.append([number,values])
                if len(result)>251:
                    raise ValueError("Import up to 250 products at a time.")
        return {"rows":result}


if __name__ == "__main__":
    try:
        payload = json.load(sys.stdin)
        print(json.dumps(template(payload) if sys.argv[1]=="template" else read(payload)))
    except (BadZipFile, ValueError, KeyError, IndexError, StopIteration, ET.ParseError, OSError, RuntimeError) as error:
        print(json.dumps({"error": str(error) or "Invalid workbook."}))
