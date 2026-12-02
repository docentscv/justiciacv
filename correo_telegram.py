#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
JusticiaCV · correo «Activa tus avisos en Telegram».
Lo lanza a mano el workflow «Correo Telegram» (pestaña Actions). Envía a cada cuenta con el alta hecha y sin Telegram
conectado un correo con SU enlace personal (t.me/justiciacv_avisos_bot?start=CODIGO): al pulsarlo se abre Telegram
y solo tiene que darle a «Iniciar».
Variables: SUPABASE_URL, SUPABASE_SERVICE_KEY, GMAIL_USER, GMAIL_APP_PASSWORD,
           JCV_SOLO_PRUEBA=1 (solo a los administradores), JCV_REENVIAR=1 (también a quien ya lo recibió).
Gmail permite unos 500 correos al día: se envían como mucho 400 por pasada (si hay más, vuelve a lanzarlo al día siguiente).
"""
import html, os, smtplib, sys, time
from email.message import EmailMessage
from email.utils import formataddr

import requests

BOT = 'justiciacv_avisos_bot'
WEB = 'https://docentscv.github.io/justiciacv/'
MAXIMO = 400


def api(ruta, datos):
    k = os.environ['SUPABASE_SERVICE_KEY']
    h = {'apikey': k, 'Content-Type': 'application/json'}
    if k.startswith('eyJ'):
        h['Authorization'] = 'Bearer ' + k
    r = requests.post(os.environ['SUPABASE_URL'].rstrip('/') + '/rest/v1/rpc/' + ruta, headers=h, json=datos, timeout=60)
    if r.status_code >= 300:
        raise RuntimeError(f'Supabase {ruta}: HTTP {r.status_code}: {r.text[:200]}')
    return r.json() if r.text else None


def nombre_pila(n):
    n = (n or '').strip()
    if ',' in n:
        n = n.split(',', 1)[1].strip()
    n = n.split(' ')[0] if n else ''
    return n[:1].upper() + n[1:].lower() if n else ''


def correo(destino, nombre, token):
    enlace = f'https://t.me/{BOT}?start={token}'
    hola = f'Hola, {html.escape(nombre)}:' if nombre else 'Hola:'
    m = EmailMessage()
    m['Subject'] = 'Activa tus avisos de JusticiaCV en Telegram'
    m['From'] = formataddr(('JusticiaCV', os.environ['GMAIL_USER']))
    m['To'] = destino
    m.set_content(
        f"{hola.replace('&amp;', '&')}\n\n"
        "Ya puedes recibir en Telegram tus avisos personales de JusticiaCV:\n"
        "- Los viernes, cuando sale el listado provisional: cuántas ofertas hay de tu cuerpo y cuál te queda más cerca de casa.\n"
        "- Los martes, tras la adjudicación: tu puesto, cuánta gente tienes delante y hasta dónde llegó tu grupo.\n\n"
        f"Para activarlo, abre este enlace en el móvil y pulsa «Iniciar» en Telegram:\n{enlace}\n\n"
        "Es gratis durante todo 2026. Para dejar de recibirlos, escribe /baja al bot.\n\n"
        f"JusticiaCV · {WEB}\nRecibes este correo porque tienes una cuenta en JusticiaCV.")
    m.add_alternative(f"""<!DOCTYPE html><html><body style="margin:0;background:#eef2f8">
<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0D1B36">
 <div style="background:#13295B;border-radius:16px 16px 0 0;padding:20px 24px;color:#fff">
  <div style="font-size:22px;font-weight:bold">JusticiaCV</div>
  <div style="font-size:14px;color:#cdd6eb">Bolsa de interinos de Justicia · Comunitat Valenciana</div>
 </div>
 <div style="background:#fff;border-radius:0 0 16px 16px;padding:24px">
  <p style="font-size:16px;margin:0 0 12px">{hola}</p>
  <p style="font-size:16px;line-height:1.5;margin:0 0 12px">Ya puedes recibir en <b>Telegram</b> tus avisos personales:</p>
  <p style="font-size:15px;line-height:1.6;margin:0 0 6px">📋 <b>Los viernes</b>, cuando sale el listado provisional: cuántas ofertas hay de tu cuerpo y cuál te queda más cerca de casa.</p>
  <p style="font-size:15px;line-height:1.6;margin:0 0 20px">📊 <b>Los martes</b>, tras la adjudicación: tu puesto, cuánta gente tienes delante y hasta dónde llegó tu grupo.</p>
  <p style="text-align:center;margin:24px 0"><a href="{enlace}" style="background:#229ED9;color:#fff;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:17px;display:inline-block">Activar en Telegram</a></p>
  <p style="font-size:14px;color:#5A6985;line-height:1.5;text-align:center;margin:0 0 20px">Se abrirá Telegram: solo tienes que pulsar <b>«Iniciar»</b>.</p>
  <p style="font-size:13px;color:#5A6985;line-height:1.5;margin:0">Es gratis durante todo 2026. Para dejar de recibirlos, escribe <b>/baja</b> al bot. Si el botón no funciona, abre este enlace en el móvil:<br><a href="{enlace}" style="color:#13295B">{enlace}</a></p>
 </div>
 <p style="font-size:12px;color:#5A6985;text-align:center;margin:16px 0 0">JusticiaCV · web independiente y no oficial · <a href="{WEB}" style="color:#5A6985">docentscv.github.io/justiciacv</a><br>Recibes este correo porque tienes una cuenta en JusticiaCV.</p>
</div></body></html>""", subtype='html')
    return m


def main():
    for v in ('SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'GMAIL_USER', 'GMAIL_APP_PASSWORD'):
        if not os.environ.get(v):
            print(f'Falta el secreto {v} en GitHub.')
            return 1
    prueba = os.environ.get('JCV_SOLO_PRUEBA') == '1'
    filas = api('telegram_para_correo', {'p_solo_admin': prueba, 'p_reenviar': prueba or os.environ.get('JCV_REENVIAR') == '1'}) or []
    print(f'Cuentas a las que enviar{" (prueba: solo administradores)" if prueba else ""}: {len(filas)}'
          + (f'. Hoy se envían {MAXIMO}; lanza otra vez mañana para el resto.' if len(filas) > MAXIMO else '.'))
    filas = filas[:MAXIMO]
    if not filas:
        return 0
    ok, mal, hechos = 0, 0, []
    s = smtplib.SMTP('smtp.gmail.com', 587, timeout=60)
    s.starttls()
    s.login(os.environ['GMAIL_USER'], os.environ['GMAIL_APP_PASSWORD'])
    try:
        for i, f in enumerate(filas, 1):
            try:
                s.send_message(correo(f['email'], nombre_pila(f.get('nombre')), f['token']))
                ok += 1
                hechos.append(f['user_id'])
            except smtplib.SMTPServerDisconnected:
                s = smtplib.SMTP('smtp.gmail.com', 587, timeout=60)
                s.starttls()
                s.login(os.environ['GMAIL_USER'], os.environ['GMAIL_APP_PASSWORD'])
                mal += 1
            except Exception as e:                                   # noqa: BLE001
                mal += 1
                print(f'  un correo no se ha enviado ({type(e).__name__}).')
            if len(hechos) >= 25 or i == len(filas):                 # apuntar los enviados por tandas
                if hechos and not prueba:
                    api('telegram_correo_marcar', {'p_users': hechos})
                hechos = []
            time.sleep(1.5)
    finally:
        try:
            s.quit()
        except Exception:                                            # noqa: BLE001
            pass
    print(f'Correos enviados: {ok} · fallidos: {mal}.')
    return 0 if ok or not mal else 1


if __name__ == '__main__':
    sys.exit(main())
