"""
PDF Generator for Notas Certificadas (UPTPC) using ReportLab.
Matches the exact layout, typography, alignment, borders, totals, legal text,
Spanish date in words, and signature positions of the 11 reference PDFs,
compactly fitted onto a single Letter page.
"""

import io
import os
import zipfile
from datetime import datetime
from typing import Any, Dict, List

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    Image,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from engine import PNF_CONFIG

LOGO_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "logo-000.png")

MESES_ES = [
    "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
]

DIAS_PALABRAS = {
    1: "uno", 2: "dos", 3: "tres", 4: "cuatro", 5: "cinco", 6: "seis",
    7: "siete", 8: "ocho", 9: "nueve", 10: "diez", 11: "once", 12: "doce",
    13: "trece", 14: "catorce", 15: "quince", 16: "dieciseis", 17: "diecisiete",
    18: "dieciocho", 19: "diecinueve", 20: "veinte", 21: "veintiuno",
    22: "veintidos", 23: "veintitres", 24: "veinticuatro", 25: "veinticinco",
    26: "veintiseis", 27: "veintisiete", 28: "veintiocho", 29: "veintinueve",
    30: "treinta", 31: "treinta y uno",
}


def _year_to_words(year: int) -> str:
    if year == 2026:
        return "dos mil veintiseis"
    if year == 2025:
        return "dos mil veinticinco"
    if year == 2027:
        return "dos mil veinticinco" if False else "dos mil veintisiete"
    if 2000 <= year <= 2099:
        rem = year - 2000
        if rem == 0:
            return "dos mil"
        if rem in DIAS_PALABRAS:
            return f"dos mil {DIAS_PALABRAS[rem]}"
    return str(year)


def format_spanish_date(dt: datetime) -> str:
    d_word = DIAS_PALABRAS.get(dt.day, str(dt.day))
    mes = MESES_ES[dt.month]
    y_word = _year_to_words(dt.year)
    return (
        f"En la ciudad de Puerto Cabello a los {d_word} ({dt.day:02d}) días del mes de "
        f"{mes} del año {y_word} ({dt.year})"
    )


def _build_top_banner() -> Table:
    style_hdr = ParagraphStyle("hdr", fontName="Helvetica", fontSize=8.8, leading=10.2, alignment=1)
    hdr_text = (
        "REPÚBLICA BOLIVARIANA DE VENEZUELA<br/>"
        "MINISTERIO DEL PODER POPULAR PARA LA EDUCACIÓN UNIVERSITARIA<br/>"
        "UNIVERSIDAD POLITÉCNICA TERRITORIAL DE PUERTO CABELLO<br/>"
        "SECRETARÍA DEL CONSEJO DE GESTIÓN UNIVERSITARIA<br/>"
        "<font size='10'><b>CERTIFICACIÓN</b></font>"
    )
    logo_cell: Any = ""
    if os.path.exists(LOGO_PATH):
        logo_cell = Image(LOGO_PATH, width=54, height=42)

    banner = Table([[logo_cell, Paragraph(hdr_text, style_hdr), ""]], colWidths=[65, 390, 65])
    banner.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ALIGN", (0, 0), (0, 0), "LEFT"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
    ]))
    return banner


def _build_student_box(student: Dict[str, Any]) -> Table:
    cfg = PNF_CONFIG[student["pensum"]]
    if student["nivel"] == "TSU":
        pnf_label = cfg.get("nombre_tsu", cfg["nombre"])
    else:
        pnf_label = cfg.get("nombre_sup", cfg["nombre"])

    st_lbl = ParagraphStyle("st_lbl", fontName="Helvetica-Bold", fontSize=8, alignment=1)
    st_val = ParagraphStyle("st_val", fontName="Helvetica", fontSize=8, alignment=1)

    id_table = Table(
        [
            [Paragraph("APELLIDOS Y NOMBRES", st_lbl), Paragraph("CÉDULA", st_lbl), Paragraph("PNF", st_lbl)],
            [Paragraph(student["nombre"], st_val), Paragraph(student["cedula"], st_val), Paragraph(pnf_label, st_val)],
        ],
        colWidths=[250, 90, 180],
    )
    id_table.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.7, colors.black),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 2.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
    ]))
    return id_table


def _generate_ptf_certificate_pdf(
    student: Dict[str, Any],
    directivos: Dict[str, Dict[str, str]],
    fecha_texto: str = "",
) -> bytes:
    """
    Generate PDF certificate for Traditional Training Programs (PTF: AXC, RXC),
    matching the exact layout from the official PTF reference reports.
    """
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=42,
        rightMargin=42,
        topMargin=22,
        bottomMargin=20,
    )

    cfg = PNF_CONFIG[student["pensum"]]
    sec = directivos.get("secretario", {})
    ctl = directivos.get("control", {})
    sec_nombre = sec.get("nombre", "Dra. Blanca A. Crespo C.")
    sec_cedula = sec.get("cedula", "V-10.959.330")

    style_body = ParagraphStyle("pbody", fontName="Helvetica", fontSize=8.8, leading=10.8, alignment=0)
    st_sec = ParagraphStyle("psec", fontName="Helvetica-Bold", fontSize=8, alignment=1)
    st_th = ParagraphStyle("pth", fontName="Helvetica-Bold", fontSize=7, alignment=1)
    st_td = ParagraphStyle("ptd", fontName="Helvetica", fontSize=7, leading=8.2, alignment=0)
    st_td_c = ParagraphStyle("ptdc", fontName="Helvetica", fontSize=7, leading=8.2, alignment=1)
    st_sem = ParagraphStyle("psem", fontName="Helvetica-Bold", fontSize=7.5, alignment=0)
    st_sem_ira = ParagraphStyle("psemira", fontName="Helvetica", fontSize=7.3, alignment=0)

    ptf_label = cfg.get("nombre_ptf", cfg["nombre"])
    st_lbl = ParagraphStyle("pst_lbl", fontName="Helvetica-Bold", fontSize=8, alignment=1)
    st_val = ParagraphStyle("pst_val", fontName="Helvetica", fontSize=8, alignment=1)

    id_table = Table(
        [
            [Paragraph("APELLIDOS Y NOMBRES", st_lbl), Paragraph("CÉDULA", st_lbl), Paragraph("PTF", st_lbl)],
            [Paragraph(student["nombre"], st_val), Paragraph(student["cedula"], st_val), Paragraph(ptf_label, st_val)],
        ],
        colWidths=[250, 96, 182],
    )
    id_table.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.7, colors.black),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]))

    elements: List[Any] = [
        _build_top_banner(),
        Spacer(1, 5),
        Paragraph(
            f"Quien suscribe, <b>{sec_nombre}</b>, titular de la cédula de identidad {sec_cedula}, "
            "Secretaria del Consejo de Gestión Universitaria de la Universidad Politécnica Territorial "
            "de Puerto Cabello, certifica al Ciudadano (a):",
            style_body,
        ),
        Spacer(1, 4),
        id_table,
        Spacer(1, 5),
        Paragraph(
            "quien cursó y aprobó todas las unidades curriculares del Plan de estudios del Programa Tradicional de "
            "Formación (PTF) para obtener el Título de <b>TÉCNICO SUPERIOR UNIVERSITARIO</b> logrando las siguientes calificaciones:",
            style_body,
        ),
        Spacer(1, 5),
        Paragraph("UNIDADES CURRICULARES CURSADAS", st_sec),
        Spacer(1, 3),
    ]

    # 8 columns: [cod_rector, cod_mat, nombre, semestre, uc, nota, lapso, obs] = 528pt
    col_widths = [48, 44, 206, 48, 26, 34, 52, 70]
    table_data: List[List[Any]] = [
        [
            Paragraph("CODIGO", st_th),
            "",
            Paragraph("NOMBRE DE LA ASIGNATURA", st_th),
            Paragraph("SEMESTRE", st_th),
            Paragraph("UC", st_th),
            Paragraph("NOTA", st_th),
            Paragraph("LAPSO", st_th),
            Paragraph("OBSERVACIÓN", st_th),
        ]
    ]
    row_styles = [
        ("SPAN", (0, 0), (1, 0)),
        ("LINEABOVE", (0, 0), (-1, 0), 0.8, colors.black),
        ("LINEBELOW", (0, 0), (-1, 0), 0.8, colors.black),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 1.4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1.4),
        ("LEFTPADDING", (0, 0), (-1, -1), 2),
        ("RIGHTPADDING", (0, 0), (-1, -1), 2),
    ]

    trayectos_pdf = [(t_num, s_list) for t_num, s_list in student["trayectos"] if s_list]

    for idx, (t_num, s_list) in enumerate(trayectos_pdf):
        if not s_list:
            continue
        r_idx = len(table_data)
        table_data.append([
            "",
            Paragraph(f"SEMESTRE:   {t_num}", st_sem),
            "", "", "", "", "", "",
        ])
        row_styles.append(("SPAN", (1, r_idx), (7, r_idx)))
        row_styles.append(("LINEBELOW", (0, r_idx), (-1, r_idx), 0.5, colors.black))
        row_styles.append(("TOPPADDING", (0, r_idx), (-1, r_idx), 3.0))
        row_styles.append(("BOTTOMPADDING", (0, r_idx), (-1, r_idx), 3.0))

        for s in s_list:
            if not s["approved"]:
                continue
            table_data.append([
                Paragraph(s["cod_rector"], st_td),
                Paragraph(s["cod_mat"], st_td),
                Paragraph(s["nombre_uc"][:44], st_td),
                Paragraph(str(t_num), st_td_c),
                Paragraph(str(s["creditos"]), st_td_c),
                Paragraph(s["nota_display"], st_td_c),
                Paragraph(s["lapso_year"], st_td_c),
                Paragraph(s["obs"], st_td_c),
            ])

        sem_stat = student["trayecto_stats"].get(t_num, {"uc": 0, "ira": 0.0})
        ira_str = f"{sem_stat['ira']:.3f}".replace(".", ", ")
        r_ira = len(table_data)
        table_data.append([
            Paragraph(
                f"IRA del Semestre: {ira_str}&nbsp;&nbsp;&nbsp;Total UC del Semestre: {sem_stat['uc']}",
                st_sem_ira,
            ),
            "", "", "", "", "", "", "",
        ])
        row_styles.append(("SPAN", (0, r_ira), (7, r_ira)))
        row_styles.append(("LINEABOVE", (0, r_ira), (-1, r_ira), 0.5, colors.black))
        row_styles.append(("LINEBELOW", (0, r_ira), (-1, r_ira), 0.5, colors.black))
        row_styles.append(("TOPPADDING", (0, r_ira), (-1, r_ira), 3))
        row_styles.append(("BOTTOMPADDING", (0, r_ira), (-1, r_ira), 4))

    grades_table = Table(table_data, colWidths=col_widths, repeatRows=1)
    grades_table.setStyle(TableStyle(row_styles))
    elements.append(grades_table)
    elements.append(Spacer(1, 8))

    # Totals box (528pt)
    st_tot = ParagraphStyle("ptot", fontName="Helvetica-Bold", fontSize=7.8, alignment=1)
    ira_pdf_val = min(student["ira_certificado"], student["ira_historico"])
    ira_tot_str = f"{ira_pdf_val:.3f}".replace(".", ", ")
    tot_table = Table(
        [[
            Paragraph(f"Unidades de Créditos Cursadas y Aprobadas T.S.U.: {student['uc_total']}", st_tot),
            Paragraph(f"Índice de Rendimiento Académico: {ira_tot_str}", st_tot),
        ]],
        colWidths=[280, 248],
    )
    tot_table.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.7, colors.black),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    elements.append(tot_table)
    elements.append(Spacer(1, 8))

    # PTF Legal footer (Gaceta Oficial N° 5342)
    st_legal = ParagraphStyle("plegal", fontName="Helvetica", fontSize=7.2, leading=9.0, alignment=0)
    legal_text = (
        "Reglamento general de Evaluación del rendimiento estudiantil de los Institutos y Colegios Universitarios:<br/>"
        "1) Según Gaceta Oficial N° 5342, de fecha 06/05/1999, art. 16: Expresa La Escala de Evaluación del uno (01) "
        "al veinte (20); y el art. 17: expresa que la Nota Mínima Aprobatoria es de diez (10) puntos para carreras tradicionales."
    )
    elements.append(Paragraph(legal_text, st_legal))
    elements.append(Spacer(1, 10))

    if not fecha_texto:
        fecha_texto = format_spanish_date(datetime.now())
    st_fecha = ParagraphStyle("pfecha", fontName="Helvetica", fontSize=8, alignment=0)
    elements.append(Paragraph(fecha_texto, st_fecha))
    elements.append(Spacer(1, 24))

    # Signatures
    st_sig = ParagraphStyle("psig", fontName="Helvetica", fontSize=7.5, leading=9.2, alignment=1)
    sig_sec_table = Table(
        [[
            Paragraph(
                f"<b>{sec_nombre.upper()}</b><br/>"
                f"{sec.get('cargo', 'Secretario del Consejo de Gestión Universitaria')}<br/>"
                f"{sec.get('resolucion', 'Resolución N° 34 de fecha 20/07/2022')}<br/>"
                f"{sec.get('gaceta', 'Gaceta Oficial República Bolivariana de Venezuela')} "
                f"{sec.get('numero', 'N° 457.753 de fecha 22/07/2022')}",
                st_sig,
            )
        ]],
        colWidths=[280],
    )
    sig_sec_table.setStyle(TableStyle([
        ("LINEABOVE", (0, 0), (0, 0), 0.7, colors.black),
        ("TOPPADING", (0, 0), (-1, -1), 3),
    ]))
    elements.append(Table([["", sig_sec_table, ""]], colWidths=[124, 280, 124]))
    elements.append(Spacer(1, 16))

    st_sig_l = ParagraphStyle("psigl", fontName="Helvetica", fontSize=7.5, leading=9.2, alignment=0)
    sig_ctl_table = Table(
        [[
            Paragraph(
                f"Vo Bo {ctl.get('nombre', 'Dra. Zorangel E. Aponte Q.')}<br/>"
                f"{ctl.get('cargo', 'Jefa de Control de Estudios')}",
                st_sig_l,
            )
        ]],
        colWidths=[200],
    )
    sig_ctl_table.setStyle(TableStyle([
        ("LINEABOVE", (0, 0), (0, 0), 0.7, colors.black),
        ("TOPPADING", (0, 0), (-1, -1), 3),
    ]))
    elements.append(Table([[sig_ctl_table, ""]], colWidths=[200, 328]))

    doc.build(elements)
    return buf.getvalue()


class _CertCanvas(rl_canvas.Canvas):
    """Canvas that draws a footer only when the certificate spans more than 1 page."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self._saved_page_states: List[Dict[str, Any]] = []

    def showPage(self) -> None:
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self) -> None:
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            if num_pages > 1:
                self._draw_multipage_footer(num_pages)
            super().showPage()
        super().save()

    def _draw_multipage_footer(self, page_count: int) -> None:
        page_w, _ = letter
        self.saveState()
        self.setStrokeColor(colors.black)
        self.setLineWidth(0.5)
        self.line(46, 20, page_w - 46, 20)
        self.setFont("Helvetica", 6.5)
        self.drawString(
            46,
            11,
            "Universidad Politécnica Territorial de Puerto Cabello — Secretaría del Consejo de Gestión Universitaria",
        )
        self.drawRightString(page_w - 46, 11, f"Página {self._pageNumber} de {page_count}")
        self.restoreState()


def _draw_later_header(canvas: Any, doc: Any) -> None:
    """Draw the institutional top banner on pages 2+ when the certificate overflows."""
    _, page_h = letter
    canvas.saveState()
    banner = _build_top_banner()
    _, bh = banner.wrap(520, 100)
    banner.drawOn(canvas, 46, page_h - 14 - bh)
    canvas.restoreState()


def generate_certificate_pdf(
    student: Dict[str, Any],
    directivos: Dict[str, Dict[str, str]],
    fecha_texto: str = "",
) -> bytes:
    if student.get("tipo") == "PTF":
        return _generate_ptf_certificate_pdf(student, directivos, fecha_texto=fecha_texto)
    buf = io.BytesIO()
    page_w, page_h = letter
    left_m, right_m, bottom_m = 46, 46, 22
    content_w = page_w - left_m - right_m

    doc = BaseDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=left_m,
        rightMargin=right_m,
        topMargin=14,
        bottomMargin=bottom_m,
    )
    frame_first = Frame(left_m, bottom_m, content_w, page_h - 14 - bottom_m, id="first", topPadding=0, bottomPadding=0, leftPadding=0, rightPadding=0)
    frame_later = Frame(left_m, bottom_m, content_w, page_h - 78 - bottom_m, id="later", topPadding=0, bottomPadding=0, leftPadding=0, rightPadding=0)
    doc.addPageTemplates([
        PageTemplate(id="FirstPage", frames=[frame_first]),
        PageTemplate(id="LaterPages", frames=[frame_later], onPage=_draw_later_header),
    ])

    cfg = PNF_CONFIG[student["pensum"]]
    sec = directivos.get("secretario", {})
    ctl = directivos.get("control", {})
    sec_nombre = sec.get("nombre", "Dra. Blanca A. Crespo C.")
    sec_cedula = sec.get("cedula", "V-10.959.330")

    style_body = ParagraphStyle("body", fontName="Helvetica", fontSize=8.5, leading=10.0, alignment=0)
    st_sec = ParagraphStyle("sec", fontName="Helvetica-Bold", fontSize=7.4, alignment=1)
    st_th = ParagraphStyle("th", fontName="Helvetica-Bold", fontSize=6.8, alignment=1)
    st_td = ParagraphStyle("td", fontName="Helvetica", fontSize=6.4, leading=7.1, alignment=0)
    st_td_c = ParagraphStyle("tdc", fontName="Helvetica", fontSize=6.4, leading=7.1, alignment=1)
    st_tray = ParagraphStyle("tray", fontName="Helvetica-Bold", fontSize=6.8, alignment=0)
    st_tray_r = ParagraphStyle("trayr", fontName="Helvetica", fontSize=6.8, alignment=2)

    elements: List[Any] = [
        NextPageTemplate("LaterPages"),
        _build_top_banner(),
        Spacer(1, 2),
        Paragraph(
            f"Quien suscribe, <b>{sec_nombre}</b>, titular de la cédula de identidad {sec_cedula}, "
            "Secretario del Consejo de Gestión Universitaria de la Universidad Politécnica Territorial "
            "de Puerto Cabello <b>certifica</b> al Ciudadano (a):",
            style_body,
        ),
        Spacer(1, 2),
        _build_student_box(student),
        Spacer(1, 2),
    ]

    titulo_label = cfg["titulo_tsu"] if student["nivel"] == "TSU" else cfg["titulo_sup"]
    elements.append(
        Paragraph(
            "quien cursó y aprobó todas las unidades curriculares del Plan de Estudios del Programa Nacional "
            f"de Formación para obtener el Título de {titulo_label}, logrando las siguientes calificaciones:",
            style_body,
        )
    )
    elements.append(Spacer(1, 2))
    elements.append(Paragraph("UNIDADES CURRICULARES CURSADAS", st_sec))
    elements.append(Spacer(1, 2))

    col_widths = [60, 42, 238, 28, 36, 42, 74]
    table_data: List[List[Any]] = [
        [
            Paragraph("CÓDIGO", st_th),
            "",
            Paragraph("UNIDAD CURRICULAR", st_th),
            Paragraph("UC", st_th),
            Paragraph("NOTA", st_th),
            Paragraph("LAPSO", st_th),
            Paragraph("OBSERVACIÓN", st_th),
        ]
    ]
    row_styles = [
        ("SPAN", (0, 0), (1, 0)),
        ("BOX", (0, 0), (-1, -1), 0.7, colors.black),
        ("LINEABOVE", (0, 0), (-1, 0), 0.7, colors.black),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 0.4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0.4),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
    ]

    trayectos_pdf = [(t_num, s_list) for t_num, s_list in student["trayectos"] if s_list]

    for idx, (t_num, s_list) in enumerate(trayectos_pdf):
        if not s_list:
            continue
        t_stat = student["trayecto_stats"].get(t_num, {"uc": 0, "ira": 0.0})
        ira_str = f"{t_stat['ira']:.3f}" if t_stat["ira"] > 0 else ""
        r_idx = len(table_data)
        table_data.append([
            Paragraph(f"&nbsp;&nbsp;&nbsp;Trayecto:  {t_num}", st_tray),
            "",
            Paragraph(
                f"IRA {t_num} del Trayecto: {ira_str}&nbsp;&nbsp;&nbsp;Total UC del Trayecto: {t_stat['uc']}",
                st_tray_r,
            ),
            "",
            "",
            "",
            "",
        ])
        row_styles.append(("SPAN", (0, r_idx), (1, r_idx)))
        row_styles.append(("SPAN", (2, r_idx), (6, r_idx)))
        row_styles.append(("TOPPADDING", (0, r_idx), (-1, r_idx), 2.0))
        row_styles.append(("BOTTOMPADDING", (0, r_idx), (-1, r_idx), 2.0))

        for s in s_list:
            if not s["approved"]:
                continue
            table_data.append([
                Paragraph(s["cod_rector"], st_td),
                Paragraph(s["cod_mat"], st_td),
                Paragraph(s["nombre_uc"][:46], st_td),
                Paragraph(str(s["creditos"]), st_td_c),
                Paragraph(s["nota_display"], st_td_c),
                Paragraph(s["lapso_year"], st_td_c),
                Paragraph(s["obs"], st_td_c),
            ])

        if idx < len(trayectos_pdf) - 1:
            separator_idx = len(table_data)
            table_data.append(["", "", "", "", "", "", ""])
            row_styles.append(("LINEABOVE", (0, separator_idx), (-1, separator_idx), 0.5, colors.black))
            row_styles.append(("TOPPADDING", (0, separator_idx), (-1, separator_idx), 1.0))
            row_styles.append(("BOTTOMPADDING", (0, separator_idx), (-1, separator_idx), 1.0))

    grades_table = Table(table_data, colWidths=col_widths, repeatRows=1)
    grades_table.setStyle(TableStyle(row_styles))
    elements.append(grades_table)
    elements.append(Spacer(1, 3))

    # Totals box (520pt)
    st_tot = ParagraphStyle("tot", fontName="Helvetica", fontSize=7.5, alignment=1)
    ira_pdf_val = min(student["ira_certificado"], student["ira_historico"])
    if student["nivel"] == "TSU":
        tot_table = Table(
            [
                [Paragraph(f"Unidades de Créditos Cursadas y Aprobadas: {student['uc_total']}", st_tot)],
                [Paragraph(f"Índice de Rendimiento Académico: {ira_pdf_val:.3f}", st_tot)],
            ],
            colWidths=[520],
        )
        tot_table.setStyle(TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.7, colors.black),
            ("TOPPADDING", (0, 0), (-1, -1), 2),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ]))
    else:
        niv_lbl = "Ing." if cfg["grado_sup"] == "I" else "Lic."
        tot_table = Table(
            [
                [
                    Paragraph(f"Unidades de Créditos Cursadas y Aprobadas T.S.U.: {student['uc_tsu']}", st_tot),
                    Paragraph(f"Unidades de Créditos Cursadas y Aprobadas {niv_lbl}: {student['uc_sup']}", st_tot),
                    Paragraph(f"UC Total: {student['uc_total']}", st_tot),
                ],
                [
                    Paragraph(f"Índice de Rendimiento Académico: {ira_pdf_val:.3f}", st_tot),
                    "",
                    "",
                ],
            ],
            colWidths=[215, 215, 90],
        )
        tot_table.setStyle(TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.7, colors.black),
            ("SPAN", (0, 1), (2, 1)),
            ("TOPPADDING", (0, 0), (-1, -1), 2),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ]))
    elements.append(tot_table)
    elements.append(Spacer(1, 4))

    # Legal guidelines
    st_legal = ParagraphStyle("legal", fontName="Helvetica", fontSize=6.0, leading=7.2, alignment=0)
    legal_text = (
        "Lineamiento de Evaluación del desempeño estudiantil en los PNF:<br/>"
        "1) Según Resolución N° 549, Gaceta Oficial N° 39.483, de fecha 09/08/2010, art. 31: La Escala de Evaluación era de 01 al 05, siendo la Nota Mínima Aprobatoria 03 ptos.<br/>"
        "Lineamiento de Evaluación del desempeño estudiantil en los PNF en el Marco de la Misión Sucre y Misión Alma Mater:<br/>"
        "1) Según Resolución N° 2593, Gaceta Oficial N° 39.839, de fecha 10/01/2012, art. 18: La Escala de Evaluación es de 01 al 20, siendo la Nota Mínima Aprobatoria 12 ptos.<br/>"
        "2) Según Resolución N° 2593, Gaceta Oficial N° 39.839, de fecha 10/01/2012, art. 19: Para la UC Proyecto, la Nota Mínima Aprobatoria es de 16 ptos."
    )
    elements.append(Paragraph(legal_text, st_legal))
    elements.append(Spacer(1, 3))

    if not fecha_texto:
        fecha_texto = format_spanish_date(datetime.now())
    st_fecha = ParagraphStyle("fecha", fontName="Helvetica", fontSize=7.4, alignment=1)

    # Signatures: Dra. Blanca centered, then Dra. Zorangel on bottom-left
    st_sig = ParagraphStyle("sig", fontName="Helvetica", fontSize=6.6, leading=7.6, alignment=1)

    sig_sec_table = Table(
        [[
            Paragraph(
                f"<b>{sec_nombre}</b><br/>"
                f"{sec.get('cargo', 'Secretario del Consejo de Gestión Universitaria')}<br/>"
                f"{sec.get('resolucion', 'Resolución N° 34 de fecha 20/07/2022')}<br/>"
                f"{sec.get('gaceta', 'Gaceta Oficial República Bolivariana de Venezuela')}<br/>"
                f"{sec.get('numero', 'N° 457.753 de fecha 22/07/2022')}",
                st_sig,
            )
        ]],
        colWidths=[220],
    )
    sig_sec_table.setStyle(TableStyle([
        ("LINEABOVE", (0, 0), (0, 0), 0.7, colors.black),
        ("TOPPADING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
    ]))
    sec_wrapper = Table([["", sig_sec_table, ""]], colWidths=[150, 220, 150])
    sec_wrapper.setStyle(TableStyle([
        ("TOPPADING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
    ]))

    sig_ctl_table = Table(
        [[
            Paragraph(
                f"<b>{ctl.get('nombre', 'Dra. Zorangel E. Aponte Q.')}</b><br/>"
                f"{ctl.get('cargo', 'Jefa de Control de Estudios')}<br/>"
                f"{ctl.get('resolucion', 'Resolución N° 07-2022 de fecha 01/11/2022')}<br/>"
                f"{ctl.get('gaceta', 'Consejo N° 07 de fecha 01/11/2022')}",
                st_sig,
            )
        ]],
        colWidths=[200],
    )
    sig_ctl_table.setStyle(TableStyle([
        ("LINEABOVE", (0, 0), (0, 0), 0.7, colors.black),
        ("TOPPADING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
    ]))
    ctl_wrapper = Table([[sig_ctl_table, ""]], colWidths=[200, 320])
    ctl_wrapper.setStyle(TableStyle([
        ("TOPPADING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
    ]))

    elements.append(KeepTogether([
        Paragraph(fecha_texto, st_fecha),
        Spacer(1, 9),
        sec_wrapper,
        Spacer(1, 5),
        ctl_wrapper,
    ]))

    doc.build(elements, canvasmaker=_CertCanvas)
    return buf.getvalue()


def generate_batch_zip(
    students: List[Dict[str, Any]],
    directivos: Dict[str, Dict[str, str]],
    fecha_texto: str = "",
) -> bytes:
    zbuf = io.BytesIO()
    with zipfile.ZipFile(zbuf, "w", zipfile.ZIP_DEFLATED) as zf:
        for st in students:
            pdf_bytes = generate_certificate_pdf(st, directivos, fecha_texto=fecha_texto)
            fname = f"{st['pensum']}_{st['nivel']}/{st['cedula']}_{st['pensum']}_{st['nivel']}.pdf"
            zf.writestr(fname, pdf_bytes)
    return zbuf.getvalue()


def generate_grado_list_pdf(
    items: List[Dict[str, Any]],
    lapso_grado: str = "2026-2",
    mode: str = "alpha",
    modalidad_filter: str = "",
) -> bytes:
    """
    Generate an official PDF listing of all students marked for graduation:
    - mode='alpha': grouped by PNF + exit level, alphabetical order.
    - mode='ira_carrera': grouped by PNF + exit level, ranked by IRA desc (Pos. 1°, 2°, ...).
    - mode='ira_general': unified ranking across selected PNFs/levels, ranked by IRA desc.
    """
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=36,
        rightMargin=36,
        topMargin=24,
        bottomMargin=24,
    )

    st_title = ParagraphStyle("gl_t", fontName="Helvetica-Bold", fontSize=11, alignment=1, spaceAfter=4)
    st_sub = ParagraphStyle("gl_s", fontName="Helvetica", fontSize=8.5, alignment=1, spaceAfter=10)
    st_grp = ParagraphStyle("gl_g", fontName="Helvetica-Bold", fontSize=9, spaceBefore=8, spaceAfter=4)
    st_th = ParagraphStyle("gl_th", fontName="Helvetica-Bold", fontSize=7.2, alignment=1)
    st_td = ParagraphStyle("gl_td", fontName="Helvetica", fontSize=7.2, alignment=0)
    st_tdc = ParagraphStyle("gl_tdc", fontName="Helvetica", fontSize=7.2, alignment=1)

    is_sec_only = "secre" in (modalidad_filter or "").lower()
    if is_sec_only:
        title_txt = f"LISTADO OFICIAL DE GRADUANDOS POR SECRETARÍA — LAPSO {lapso_grado}"
    elif mode == "ira_carrera":
        title_txt = f"CUADRO DE POSICIONES POR IRA Y CARRERA — ACTO {lapso_grado}"
    elif mode == "ira_general":
        title_txt = f"RANKING GENERAL POR IRA (ACTO ACADÉMICO {lapso_grado})"
    else:
        title_txt = f"LISTADO OFICIAL DE GRADUANDOS — LAPSO {lapso_grado}"

    elements: List[Any] = [
        _build_top_banner(),
        Spacer(1, 6),
        Paragraph(title_txt, st_title),
        Paragraph(f"Total general de solicitantes: <b>{len(items)}</b>", st_sub),
    ]

    if not items:
        elements.append(Paragraph("No hay estudiantes marcados para este filtro / lapso de grado.", st_sub))
        doc.build(elements)
        return buf.getvalue()

    has_actos = any(r.get("acto_label") for r in items)
    if has_actos:
        pos_col = "N°" if mode == "alpha" else "POS."
        acto_groups: List[tuple] = []
        cur_lbl = None
        cur_list: List[Dict[str, Any]] = []
        for r in items:
            lbl = r.get("acto_label") or "ACTO"
            if lbl != cur_lbl:
                if cur_list:
                    acto_groups.append((cur_lbl, cur_list))
                cur_lbl = lbl
                cur_list = [r]
            else:
                cur_list.append(r)
        if cur_list:
            acto_groups.append((cur_lbl, cur_list))

        for g_idx, (acto_lbl, grp) in enumerate(acto_groups):
            if g_idx > 0:
                elements.append(PageBreak())
            elements.append(Paragraph(f"{acto_lbl} — ({len(grp)} graduandos)", st_grp))
            tdata = [[
                Paragraph(pos_col, st_th),
                Paragraph("CÉDULA", st_th),
                Paragraph("APELLIDOS Y NOMBRES", st_th),
                Paragraph("PNF / SALIDA", st_th),
                Paragraph("MODALIDAD", st_th),
                Paragraph("NÚCLEO", st_th),
                Paragraph("UC", st_th),
                Paragraph("IRA", st_th),
            ]]
            for idx, r in enumerate(grp, 1):
                nuc_txt = (r.get("nucleo") or "Núcleo Puerto Cabello").replace("Núcleo ", "")
                mod_txt = r.get("modalidad_grado") or "Acto de Grado"
                nom_cell = r["nombre"]
                if r.get("mencion_honorifica"):
                    nom_cell = f"{r['nombre']}<br/><font size='6.5'><b>[{r['mencion_honorifica']}]</b></font>"
                pos_val = r.get("pos_general") or idx
                pos_txt = str(pos_val) if mode == "alpha" else f"{pos_val}°"
                tdata.append([
                    Paragraph(pos_txt, st_tdc),
                    Paragraph(r["cedula"], st_tdc),
                    Paragraph(nom_cell, st_td),
                    Paragraph(f"{r['pensum']} — {r['titulo']}", st_td),
                    Paragraph(mod_txt, st_tdc),
                    Paragraph(nuc_txt, st_tdc),
                    Paragraph(str(r["uc_total"]), st_tdc),
                    Paragraph(f"{r['ira_certificado']:.3f}", st_tdc),
                ])
            t = Table(tdata, colWidths=[26, 58, 150, 118, 56, 54, 28, 50], repeatRows=1)
            t.setStyle(TableStyle([
                ("GRID", (0, 0), (-1, -1), 0.5, colors.black),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e2e8f0")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 2.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
            ]))
            elements.append(t)
    elif mode == "ira_general":
        tdata = [[
            Paragraph("POS.", st_th),
            Paragraph("CÉDULA", st_th),
            Paragraph("APELLIDOS Y NOMBRES", st_th),
            Paragraph("PNF / SALIDA", st_th),
            Paragraph("MODALIDAD", st_th),
            Paragraph("NÚCLEO", st_th),
            Paragraph("UC", st_th),
            Paragraph("IRA", st_th),
        ]]
        for idx, r in enumerate(items, 1):
            nuc_txt = (r.get("nucleo") or "Núcleo Puerto Cabello").replace("Núcleo ", "")
            mod_txt = r.get("modalidad_grado") or "Acto de Grado"
            nom_cell = r["nombre"]
            if r.get("mencion_honorifica"):
                nom_cell = f"{r['nombre']}<br/><font size='6.5'><b>[{r['mencion_honorifica']}]</b></font>"
            tdata.append([
                Paragraph(f"{idx}°", st_tdc),
                Paragraph(r["cedula"], st_tdc),
                Paragraph(nom_cell, st_td),
                Paragraph(f"{r['pensum']} — {r['titulo']}", st_td),
                Paragraph(mod_txt, st_tdc),
                Paragraph(nuc_txt, st_tdc),
                Paragraph(str(r["uc_total"]), st_tdc),
                Paragraph(f"{r['ira_certificado']:.3f}", st_tdc),
            ])
        t = Table(tdata, colWidths=[26, 58, 150, 118, 56, 54, 28, 50], repeatRows=1)
        t.setStyle(TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.5, colors.black),
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e2e8f0")),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 2.5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
        ]))
        elements.append(t)
    else:
        groups: Dict[tuple, List[Dict[str, Any]]] = {}
        for it in items:
            key = (it["pensum"], it["pnf_nombre"], it["nivel"], it["titulo"])
            groups.setdefault(key, []).append(it)

        pos_hdr = "POS." if mode == "ira_carrera" else "N°"
        for (pen, pnf_nom, niv, tit), rows in groups.items():
            elements.append(Paragraph(f"{pen} — {pnf_nom} | {tit} ({len(rows)})", st_grp))
            tdata = [[
                Paragraph(pos_hdr, st_th),
                Paragraph("CÉDULA", st_th),
                Paragraph("APELLIDOS Y NOMBRES", st_th),
                Paragraph("MODALIDAD", st_th),
                Paragraph("NÚCLEO", st_th),
                Paragraph("ÚLT. LAPSO", st_th),
                Paragraph("UC", st_th),
                Paragraph("IRA", st_th),
                Paragraph("CONDICIÓN", st_th),
            ]]
            for idx, r in enumerate(rows, 1):
                pos_txt = f"{idx}°" if mode == "ira_carrera" else str(idx)
                nuc_txt = (r.get("nucleo") or "Núcleo Puerto Cabello").replace("Núcleo ", "")
                mod_txt = r.get("modalidad_grado") or "Acto de Grado"
                nom_cell = r["nombre"]
                if r.get("mencion_honorifica"):
                    nom_cell = f"{r['nombre']}<br/><font size='6.5'><b>[{r['mencion_honorifica']}]</b></font>"
                tdata.append([
                    Paragraph(pos_txt, st_tdc),
                    Paragraph(r["cedula"], st_tdc),
                    Paragraph(nom_cell, st_td),
                    Paragraph(mod_txt, st_tdc),
                    Paragraph(nuc_txt, st_tdc),
                    Paragraph(r["max_lapso"], st_tdc),
                    Paragraph(str(r["uc_total"]), st_tdc),
                    Paragraph(f"{r['ira_certificado']:.3f}", st_tdc),
                    Paragraph(r["condicion"], st_tdc),
                ])
            t = Table(tdata, colWidths=[24, 58, 158, 56, 54, 46, 26, 48, 70], repeatRows=1)
            t.setStyle(TableStyle([
                ("GRID", (0, 0), (-1, -1), 0.5, colors.black),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e2e8f0")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 2.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
            ]))
            elements.append(t)
            elements.append(Spacer(1, 6))

    doc.build(elements)
    return buf.getvalue()


def generate_menciones_pdf(
    items: List[Dict[str, Any]],
    lapso_grado: str = "2026-2",
) -> bytes:
    """Generate an official PDF report listing students awarded Summa/Magna/Cum Laude."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=36,
        rightMargin=36,
        topMargin=24,
        bottomMargin=24,
    )

    st_title = ParagraphStyle("mh_t", fontName="Helvetica-Bold", fontSize=11, alignment=1, spaceAfter=4)
    st_sub = ParagraphStyle("mh_s", fontName="Helvetica", fontSize=8.5, alignment=1, spaceAfter=10)
    st_th = ParagraphStyle("mh_th", fontName="Helvetica-Bold", fontSize=7.5, alignment=1)
    st_td = ParagraphStyle("mh_td", fontName="Helvetica", fontSize=7.5, alignment=0)
    st_tdc = ParagraphStyle("mh_tdc", fontName="Helvetica", fontSize=7.5, alignment=1)

    menc_items = [it for it in items if it.get("mencion_honorifica")]
    c_summa = sum(1 for x in menc_items if x["mencion_honorifica"] == "Summa Cum Laude")
    c_magna = sum(1 for x in menc_items if x["mencion_honorifica"] == "Magna Cum Laude")
    c_cum = sum(1 for x in menc_items if x["mencion_honorifica"] == "Cum Laude")

    elements: List[Any] = [
        _build_top_banner(),
        Spacer(1, 6),
        Paragraph(f"RELACIÓN DE MENCIONES HONORÍFICAS — ACTO {lapso_grado}", st_title),
        Paragraph(
            f"Total: <b>{len(menc_items)}</b> &nbsp;|&nbsp; "
            f"Summa Cum Laude: <b>{c_summa}</b> &nbsp;|&nbsp; "
            f"Magna Cum Laude: <b>{c_magna}</b> &nbsp;|&nbsp; "
            f"Cum Laude: <b>{c_cum}</b>",
            st_sub,
        ),
    ]

    if not menc_items:
        elements.append(Paragraph("No hay graduandos que cumplan los requisitos de mención honorífica en este período.", st_sub))
        doc.build(elements)
        return buf.getvalue()

    tdata = [[
        Paragraph("N°", st_th),
        Paragraph("CÉDULA", st_th),
        Paragraph("APELLIDOS Y NOMBRES", st_th),
        Paragraph("PNF / SALIDA", st_th),
        Paragraph("NÚCLEO", st_th),
        Paragraph("IRA", st_th),
        Paragraph("MENCIÓN HONORÍFICA", st_th),
    ]]
    for idx, r in enumerate(menc_items, 1):
        nuc_txt = (r.get("nucleo") or "Núcleo Puerto Cabello").replace("Núcleo ", "")
        tdata.append([
            Paragraph(str(idx), st_tdc),
            Paragraph(r["cedula"], st_tdc),
            Paragraph(r["nombre"], st_td),
            Paragraph(f"{r['pensum']} — {r['titulo']}", st_td),
            Paragraph(nuc_txt, st_tdc),
            Paragraph(f"{r['ira_certificado']:.3f}", st_tdc),
            Paragraph(f"<b>{r['mencion_honorifica']}</b>", st_tdc),
        ])
    t = Table(tdata, colWidths=[24, 60, 154, 126, 58, 42, 76], repeatRows=1)
    t.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.5, colors.black),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#fef3c7")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]))
    elements.append(t)
    doc.build(elements)
    return buf.getvalue()


def _build_secretaria_signature(directivos: Dict[str, Dict[str, str]], upper_name: bool = True) -> Table:
    sec = directivos.get("secretario", {})
    sec_nombre = sec.get("nombre", "Dra. Blanca A. Crespo C.")
    if upper_name:
        sec_nombre = sec_nombre.upper()
    st_sig = ParagraphStyle("csig", fontName="Helvetica", fontSize=9, leading=11.5, alignment=1)
    sig_table = Table(
        [[
            Paragraph(
                f"<b>{sec_nombre}</b><br/>"
                "Secretaria del Consejo de Gestión Universitaria<br/>"
                f"{sec.get('resolucion', 'Resolución N° 34 de fecha 20/07/2022')} "
                f"{sec.get('gaceta', 'Gaceta Oficial República')}<br/>"
                f"Bolivariana de Venezuela {sec.get('numero', 'N° 457.753 de fecha 22/07/2022')}",
                st_sig,
            )
        ]],
        colWidths=[340],
    )
    sig_table.setStyle(TableStyle([
        ("LINEABOVE", (0, 0), (0, 0), 0.8, colors.black),
        ("TOPPADING", (0, 0), (-1, -1), 4),
    ]))
    return Table([["", sig_table, ""]], colWidths=[80, 340, 80])


def generate_ubicacion_rango_pdf(
    data: Dict[str, Any],
    directivos: Dict[str, Dict[str, str]],
    fecha_texto: str = "",
) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=56, rightMargin=56, topMargin=36, bottomMargin=36)
    sec = directivos.get("secretario", {})
    sec_nombre = sec.get("nombre", "Dra. Blanca A. Crespo C.")
    sec_cedula = sec.get("cedula", "V-10.959.330")
    cfg = PNF_CONFIG[data["pensum"]]

    st_title = ParagraphStyle("ut", fontName="Helvetica-Bold", fontSize=12, alignment=1, spaceAfter=14)
    st_body = ParagraphStyle("ub", fontName="Helvetica", fontSize=10.5, leading=15, alignment=4, spaceAfter=10)
    st_name = ParagraphStyle("un", fontName="Helvetica-Bold", fontSize=11, alignment=1)
    st_pnf = ParagraphStyle("up", fontName="Helvetica-Bold", fontSize=11, alignment=1, spaceAfter=12)

    if data["nivel"] == "TSU":
        titulo_txt = "Técnico Superior Universitario"
        pnf_txt = cfg.get("nombre_tsu", cfg["nombre"])
    else:
        titulo_txt = "Ingeniero(a)" if cfg["grado_sup"] == "I" else "Licenciado(a)"
        pnf_txt = cfg.get("nombre_sup", cfg["nombre"])

    ira_est = f"{data['ira_certificado']:.2f}".replace(".", ",")
    ira_prom = f"{data['ira_promocion']:.2f}".replace(".", ",")
    if not fecha_texto:
        fecha_texto = format_spanish_date(datetime.now())

    name_box = Table([[Paragraph(data["nombre"], st_name)]], colWidths=[400])
    name_box.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.7, colors.black),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))

    prog_label = "Programa Tradicional de Formación" if cfg.get("tipo") == "PTF" else "Programa Nacional de Formación"
    elements: List[Any] = [
        _build_top_banner(),
        Spacer(1, 14),
        Paragraph("CONSTANCIAS", st_title),
        Paragraph(
            f"&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Quien suscribe, <b>{sec_nombre}</b>, titular de la cédula de identidad "
            f"{sec_cedula}, Secretaria del Consejo de Gestión Universitaria de la Universidad Politécnica Territorial "
            "de Puerto Cabello certifica al Ciudadano(a):",
            st_body,
        ),
        name_box,
        Spacer(1, 10),
        Paragraph(
            f"&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Titular de la Cédula de Identidad <b>{data['cedula']}</b>, cursó estudio "
            f"obteniendo el Título de <b>{titulo_txt}</b> en el {prog_label} en:",
            st_body,
        ),
        Paragraph(pnf_txt, st_pnf),
        Paragraph(
            f"&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Así mismo se Certifica que obtuvo el <b>{data['posicion']}</b> lugar "
            f"entre los <b>{data['total_promo']}</b> de su promoción, su índice de rendimiento académico fue de "
            f"<b>{ira_est}</b> y el de su promoción fue de <b>{ira_prom}</b>.",
            st_body,
        ),
        Spacer(1, 8),
        Paragraph(f"Documento que se emite {fecha_texto[0].lower()}{fecha_texto[1:]}.", st_body),
        Spacer(1, 42),
        _build_secretaria_signature(directivos, upper_name=True),
    ]
    doc.build(elements)
    return buf.getvalue()


def generate_prosecucion_pdf(
    student: Dict[str, Any],
    directivos: Dict[str, Dict[str, str]],
    fecha_texto: str = "",
) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=56, rightMargin=56, topMargin=36, bottomMargin=36)
    sec = directivos.get("secretario", {})
    sec_nombre = sec.get("nombre", "Dra. Blanca A. Crespo C.")
    sec_cedula = sec.get("cedula", "V-10.959.330")

    st_title = ParagraphStyle("pt", fontName="Helvetica-Bold", fontSize=11, leading=14, alignment=1, spaceAfter=16)
    st_body = ParagraphStyle("pb", fontName="Helvetica", fontSize=10.5, leading=15.5, alignment=4, spaceAfter=12)

    if not fecha_texto:
        fecha_texto = format_spanish_date(datetime.now())

    elements: List[Any] = [
        _build_top_banner(),
        Spacer(1, 14),
        Paragraph(
            "CERTIFICACIÓN DE PROSECUCIÓN DE ESTUDIOS PARA<br/>"
            "TÉCNICOS SUPERIORES UNIVERSITARIOS EGRESADOS DE LOS PROGRAMAS NACIONALES DE FORMACIÓN",
            st_title,
        ),
        Paragraph(
            f"Quien suscribe, <b>{sec_nombre}</b>, titular de la cédula de identidad {sec_cedula}, Secretaria del "
            "Consejo de Gestión Universitaria de la Universidad Politécnica Territorial de Puerto Cabello (U.P.T.P.C), "
            "designada bajo Resolución N° 34, de fecha 20/07/2022 emitida por el Ministerio del Poder Popular para la "
            "Educación Universitaria, publicada en la Gaceta Oficial de la República Bolivariana de Venezuela N° 457.753, "
            "de fecha 22 de julio del 2022, en el uso de sus atribuciones legales y reglamentarias certifica que los "
            "planes de estudios basados en los Programas Nacionales de Formación (PNF), creados bajo resolución 2.963 "
            "en Gaceta Oficial de la República Bolivariana de Venezuela N° 39.148, de fecha 27 de Marzo de 2009, "
            "permiten incorporar a Técnicos Superiores Universitarios graduados con anterioridad del área o afines, "
            "para cursar estudios conducentes a los títulos de Licenciatura o Ingeniería: siendo posible en un lapso "
            "de dos (02) años, optar a los referidos títulos de Ingeniero (a) y Licenciado (a), bajo la modalidad de "
            f"Ingreso y Prosecución. Al Técnico Superior Universitario: <b>{student['nombre']}</b> C.I: <b>{student['cedula']}</b>.",
            st_body,
        ),
        Spacer(1, 8),
        Paragraph(f"Certificación que se emite {fecha_texto[0].lower()}{fecha_texto[1:]}.", st_body),
        Spacer(1, 48),
        _build_secretaria_signature(directivos, upper_name=True),
    ]
    doc.build(elements)
    return buf.getvalue()


def generate_servicio_comunitario_pdf(
    student: Dict[str, Any],
    directivos: Dict[str, Dict[str, str]],
    fecha_texto: str = "",
) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=56, rightMargin=56, topMargin=36, bottomMargin=36)
    sec = directivos.get("secretario", {})
    sec_nombre = sec.get("nombre", "Dra. Blanca A. Crespo C.")
    sec_cedula = sec.get("cedula", "V-10.959.330")
    cfg = PNF_CONFIG[student["pensum"]]
    pnf_txt = cfg.get("nombre_tsu", cfg["nombre"])

    st_title = ParagraphStyle("sct", fontName="Helvetica-Bold", fontSize=11.5, alignment=1, spaceAfter=18)
    st_body = ParagraphStyle("scb", fontName="Helvetica", fontSize=10.5, leading=15.5, alignment=4, spaceAfter=12)

    if not fecha_texto:
        fecha_texto = format_spanish_date(datetime.now())

    elements: List[Any] = [
        _build_top_banner(),
        Spacer(1, 14),
        Paragraph("ACTA DE CULMINACIÓN DE SERVICIO COMUNITARIO", st_title),
        Paragraph(
            f"Quienes suscriben, <b>{sec_nombre}</b>, cédula de identidad N° {sec_cedula}, Secretario del Consejo "
            "de Gestión Universitaria de la Universidad Politécnica Territorial de Puerto Cabello, hacen constar que "
            f"el (la) Bachiller <b>{student['nombre']}</b> cédula de identidad N° <b>{student['cedula']}</b>, "
            f"estudiante regular del Programa Nacional de Formación en <b>{pnf_txt}</b>, cumplió con la ejecución "
            "de ciento veinte (120) horas de actividades de Servicio Comunitario según el plan de trabajo y metas "
            "establecidas en el Proyecto.",
            st_body,
        ),
        Paragraph(
            "Igualmente, se certifica un desempeño satisfactorio conforme a lo establecido en los artículos 8 y 18, "
            "de la Ley de Servicio Comunitario del Estudiante de Educación Superior (Gaceta Oficial 38.272 de fecha 14-09-05).",
            st_body,
        ),
        Spacer(1, 8),
        Paragraph(fecha_texto, st_body),
        Spacer(1, 48),
        _build_secretaria_signature(directivos, upper_name=False),
    ]
    doc.build(elements)
    return buf.getvalue()


