#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
JusticiaCV · correo «Asegura tu 2027» (diciembre 2026).
Lo lanza a mano el workflow «Correo 2027» (pestaña Actions). Va a TODAS las cuentas con correo que aún no han pagado 2027.
Quien no ha puesto su nombre recibe además el paso «Escribe tu nombre».
Variables: SUPABASE_URL, SUPABASE_SERVICE_KEY, GMAIL_USER, GMAIL_APP_PASSWORD,
           JCV_SOLO_PRUEBA=1 (solo a los administradores; para enviar a todos hay que escribir ENVIAR en el workflow).
"""
import html, os, smtplib, sys, time
from email.message import EmailMessage
from email.utils import formataddr

import requests

WEB = 'https://docentscv.github.io/justiciacv/'
ENLACE = WEB + '?o=correo2027#cuenta'
MAXIMO = 400


def _h():
    k = os.environ['SUPABASE_SERVICE_KEY']
    h = {'apikey': k}
    if k.startswith('eyJ'):
        h['Authorization'] = 'Bearer ' + k
    return h


def rest(tabla, select):
    r = requests.get(os.environ['SUPABASE_URL'].rstrip('/') + f'/rest/v1/{tabla}?select={select}', headers=_h(), timeout=60)
    if r.status_code >= 300:
        raise RuntimeError(f'Supabase {tabla}: HTTP {r.status_code}: {r.text[:200]}')
    return r.json()


def usuarios():
    base = os.environ['SUPABASE_URL'].rstrip('/') + '/auth/v1/admin/users'
    out, pagina = [], 1
    while True:
        r = requests.get(base, params={'page': pagina, 'per_page': 500}, headers=_h(), timeout=60)
        if r.status_code == 401 and 'Authorization' not in _h():
            r = requests.get(base, params={'page': pagina, 'per_page': 500},
                             headers={**_h(), 'Authorization': 'Bearer ' + os.environ['SUPABASE_SERVICE_KEY']}, timeout=60)
        if r.status_code >= 300:
            raise RuntimeError(f'Supabase usuarios: HTTP {r.status_code}: {r.text[:200]}')
        lote = r.json().get('users', [])
        out += lote
        if len(lote) < 500:
            return out
        pagina += 1


def nombre_pila(n):
    n = (n or '').strip()
    if ',' in n:
        n = n.split(',', 1)[1].strip()
    n = n.split(' ')[0] if n else ''
    return n[:1].upper() + n[1:].lower() if n else ''


def boton(texto, url, color='#F6C445', tinta='#13295B'):
    return (f'<p style="text-align:center;margin:18px 0 6px"><a href="{url}" style="background:{color};color:{tinta};'
            'padding:14px 28px;border-radius:12px;text-decoration:none;font-weight:bold;font-size:17px;display:inline-block">'
            f'{html.escape(texto)}</a></p>')


def correo(destino, nombre, sin_alta):
    hola = f'Hola, {nombre}:' if nombre else 'Hola:'
    m = EmailMessage()
    m['Subject'] = 'JusticiaCV: asegura tu 2027 por 9,99 €'
    m['From'] = formataddr(('JusticiaCV', os.environ['GMAIL_USER']))
    m['To'] = destino
    ventajas = [
        ('📍', 'Tu puesto cada semana', 'tu grupo, tu lugar y cuánta gente tienes delante'),
        ('🏠', 'Ofertas cerca de tu casa', 'con los kilómetros y el tiempo hasta cada plaza'),
        ('✈️', 'Avisos personales en Telegram y en el móvil', 'el viernes, las ofertas de tu cuerpo; el martes, tu posición'),
    ]
    paso_nombre = ('Antes, un detalle: aún no has escrito tu nombre en Mi puesto. Sin él no podemos seguirte en la bolsa. '
                   'Entra, escríbelo tal como sale en el listado y listo.')
    txt = [hola, '',
           'Hasta el 31 de diciembre, JusticiaCV es gratis para todos. Desde el 1 de enero, el área personal',
           '(Mi puesto, avisos personales, ofertas cerca de ti) cuesta 9,99 € por todo el año 2027.', '']
    txt += [f'- {t}: {d}' for _, t, d in ventajas]
    txt += ['', 'Pago único, sin renovación automática, IVA incluido. Pago seguro con Stripe (tarjeta, Apple Pay o Google Pay).',
            'Si pagas ahora no pierdes nada: sigues sin cortes hasta el 31 de diciembre de 2027.', '']
    if sin_alta:
        txt += [paso_nombre, '']
    txt += [f'Paga tu 2027 aquí (Mi cuenta → Mi puesto): {ENLACE}', '',
            'Si usas la app de Android: entra en la web desde el navegador con el mismo correo y paga allí; el acceso se activa también en la app.',
            'Invita a 3 compañeros que paguen con tu enlace y tu año te sale gratis.', '',
            'La consulta de ofertas, zonas y datos sigue siendo gratis.', '',
            f'JusticiaCV · {WEB}', 'Recibes este correo porque tienes una cuenta en JusticiaCV.']
    m.set_content('\n'.join(txt))
    lista = ''.join(f'<tr><td style="font-size:22px;padding:6px 12px 6px 0;vertical-align:top">{i}</td>'
                    f'<td style="padding:6px 0;font-size:15px;line-height:1.45"><b>{html.escape(t)}</b><br>'
                    f'<span style="color:#5A6985">{html.escape(d)}</span></td></tr>' for i, t, d in ventajas)
    aviso_nombre = (f'<div style="border:1px solid #F6C445;background:#FFF8E1;border-radius:12px;padding:12px 14px;margin:0 0 16px;'
                    f'font-size:15px;line-height:1.5">✍️ {html.escape(paso_nombre)}</div>') if sin_alta else ''
    m.add_alternative(f"""<!DOCTYPE html><html><body style="margin:0;background:#eef2f8">
<div style="font-family:Arial,Helvetica,sans-serif;max-width:540px;margin:0 auto;padding:24px;color:#0D1B36">
 <div style="background:#13295B;border-radius:16px 16px 0 0;padding:22px 24px;color:#fff">
  <div style="font-size:13px;font-weight:bold;letter-spacing:.05em;color:#F6C445">⭐ ASEGURA TU 2027</div>
  <div style="font-size:24px;font-weight:bold;margin-top:6px">Sigue con tu seguimiento personalizado</div>
  <div style="font-size:14px;color:#cdd6eb;margin-top:4px">JusticiaCV · Bolsa de interinos de Justicia · Comunitat Valenciana</div>
 </div>
 <div style="background:#fff;border-radius:0 0 16px 16px;padding:24px">
  <p style="font-size:16px;margin:0 0 10px">{html.escape(hola)}</p>
  <p style="font-size:16px;line-height:1.5;margin:0 0 14px">Hasta el <b>31 de diciembre</b>, JusticiaCV es gratis para todos.
   Desde el <b>1 de enero</b>, tu área personal cuesta <b>9,99 € por todo el año 2027</b>:</p>
  <table role="presentation" style="border-collapse:collapse;margin:0 0 14px">{lista}</table>
  <div style="background:#F2F5FA;border-radius:12px;padding:14px 16px;margin:0 0 16px;text-align:center">
   <div style="font-size:32px;font-weight:bold">9,99 €</div>
   <div style="font-size:14px;color:#5A6985">todo el año 2027 · pago único · sin renovación automática · IVA incluido</div>
  </div>
  {aviso_nombre}
  <p style="font-size:15px;line-height:1.5;margin:0">Si pagas ahora <b>no pierdes nada</b>: sigues sin cortes hasta el 31 de diciembre de 2027.</p>
  {boton('Pagar mi 2027', ENLACE)}
  <p style="font-size:13px;color:#5A6985;text-align:center;margin:0 0 16px">Pago seguro con Stripe: tarjeta, Apple Pay o Google Pay.<br>Entra con tu cuenta → Mi puesto → «Pagar 9,99 €».</p>
  <p style="font-size:14px;line-height:1.5;color:#33415c;margin:0 0 8px">📱 <b>¿Usas la app de Android?</b> Entra en la web desde el navegador con el mismo correo y paga allí: el acceso se activa también en la app.</p>
  <p style="font-size:14px;line-height:1.5;color:#33415c;margin:0 0 8px">🎁 <b>Invita a 3 compañeros</b> que paguen con tu enlace y tu año te sale gratis (Mi puesto → «Invita y gana tu año gratis»).</p>
  <p style="font-size:14px;line-height:1.5;color:#33415c;margin:0">La consulta de ofertas, zonas y datos sigue siendo gratis. ¡Felices fiestas y mucha suerte en la bolsa! 🍀</p>
 </div>
 <p style="font-size:12px;color:#5A6985;text-align:center;margin:16px 0 0">JusticiaCV · web independiente y no oficial · <a href="{WEB}condiciones-venta.html" style="color:#5A6985">Condiciones de venta</a><br>Recibes este correo porque tienes una cuenta en JusticiaCV.</p>
</div></body></html>""", subtype='html')
    return m


def main():
    falta = [v for v in ('SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'GMAIL_USER', 'GMAIL_APP_PASSWORD') if not os.environ.get(v)]
    if falta:
        print('Faltan secretos en GitHub:', ', '.join(falta))
        return 1
    prueba = os.environ.get('JCV_SOLO_PRUEBA') == '1'
    us = usuarios()
    pagados = {s['user_id'] for s in rest('suscripciones', 'user_id,pagado_hasta') if (s.get('pagado_hasta') or '') >= '2027-12-31'}
    con_alta = {x['user_id'] for x in rest('mis_listas', 'user_id')}
    nombres = {p['user_id']: p.get('nombre') for p in rest('perfiles', 'user_id,nombre')}
    admins = {a['user_id'] for a in rest('admins', 'user_id')}
    dest = [u for u in us if u.get('email') and not u.get('banned_until') and u['id'] not in pagados
            and (not prueba or u['id'] in admins)]
    print(f'Cuentas: {len(us)} · ya han pagado 2027: {len(pagados)} · a enviar{" (prueba: solo administradores)" if prueba else ""}: {len(dest)} '
          f'(de ellas sin nombre: {sum(1 for u in dest if u["id"] not in con_alta)}).')
    dest = dest[:MAXIMO]
    ok = mal = 0
    with smtplib.SMTP('smtp.gmail.com', 587, timeout=60) as s:
        s.starttls()
        s.login(os.environ['GMAIL_USER'], os.environ['GMAIL_APP_PASSWORD'])
        for u in dest:
            try:
                s.send_message(correo(u['email'], nombre_pila(nombres.get(u['id'])), u['id'] not in con_alta))
                ok += 1
            except Exception as e:                                  # noqa: BLE001
                mal += 1
                print(f'  no enviado ({type(e).__name__}).')
            time.sleep(1.5)
    print(f'Correos enviados: {ok} · fallidos: {mal}.')
    return 0 if ok or not dest else 1


if __name__ == '__main__':
    sys.exit(main())
