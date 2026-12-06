#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
JusticiaCV · correo recordatorio «Pon tu nombre, activa los avisos y Telegram».
Lo lanza a mano el workflow «Correo recordatorio» (pestaña Actions). Cada cuenta recibe solo los pasos que le faltan:
1) escribir su nombre (confirmar su fila de la bolsa), 2) activar los avisos en el móvil, 3) activar Telegram
(con SU enlace personal t.me/justiciacv_avisos_bot?start=CODIGO). A quien ya lo tiene todo no se le envía nada.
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


PASOS = {
    'nombre': ('✍️', 'Escribe tu nombre',
               'Entra en JusticiaCV → Mi puesto y escribe tu nombre tal como sale en el listado. Así verás tu cuerpo, tu grupo, '
               'tu puesto y cuánta gente tienes delante, y podremos avisarte de lo tuyo.'),
    'avisos': ('🔔', 'Activa los avisos en el móvil',
               'Abre JusticiaCV en el móvil (mejor desde la app de Android o el icono de la pantalla de inicio en iPhone) → '
               'Mi cuenta → Ajustes → «Activar avisos en este dispositivo». Te llegará una notificación cuando salgan ofertas '
               'cerca de ti y tras cada adjudicación.'),
    'telegram': ('✈️', 'Activa tus avisos en Telegram',
                 'Pulsa el botón azul, se abrirá Telegram y solo tienes que darle a «Iniciar». Los viernes te diremos cuántas '
                 'ofertas hay de tu cuerpo y cuál te queda más cerca; los martes, tu puesto y hasta dónde llegó tu grupo.'),
}


def correo(destino, nombre, faltan, token):
    hola = f'Hola, {nombre}:' if nombre else 'Hola:'
    tg = f'https://t.me/{BOT}?start={token}' if token else ''
    m = EmailMessage()
    m['Subject'] = 'JusticiaCV: ' + ('te falta poco para tenerlo todo listo' if len(faltan) < 3 else 'déjalo listo en 2 minutos')
    m['From'] = formataddr(('JusticiaCV', os.environ['GMAIL_USER']))
    m['To'] = destino
    txt = [hola, '', 'Para sacarle todo el partido a JusticiaCV (gratis durante todo 2026), te falta:', '']
    bloques = []
    for i, k in enumerate(faltan, 1):
        ico, tit, cuerpo = PASOS[k]
        txt += [f'{i}. {tit}', cuerpo]
        if k == 'telegram':
            txt.append(f'Enlace (ábrelo en el móvil): {tg}')
            boton = (f'<p style="text-align:center;margin:14px 0 4px"><a href="{tg}" style="background:#229ED9;color:#fff;'
                     'padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:16px;display:inline-block">'
                     'Activar en Telegram</a></p>')
        else:
            boton = (f'<p style="text-align:center;margin:14px 0 4px"><a href="{WEB}#cuenta" style="background:#13295B;color:#fff;'
                     'padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:16px;display:inline-block">'
                     + ('Poner mi nombre' if k == 'nombre' else 'Activar los avisos') + '</a></p>')
        txt.append('')
        bloques.append(f"""<div style="border:1px solid #dde4f0;border-radius:12px;padding:16px 18px;margin:0 0 14px">
   <div style="font-size:17px;font-weight:bold;margin:0 0 6px">{ico} {i}. {html.escape(tit)}</div>
   <div style="font-size:15px;line-height:1.55;color:#33415c">{html.escape(cuerpo).replace('«', '<b>«').replace('»', '»</b>')}</div>{boton}
  </div>""")
    txt += ['Es gratis durante todo 2026.', '', f'JusticiaCV · {WEB}', 'Recibes este correo porque tienes una cuenta en JusticiaCV.']
    m.set_content('\n'.join(txt))
    m.add_alternative(f"""<!DOCTYPE html><html><body style="margin:0;background:#eef2f8">
<div style="font-family:Arial,Helvetica,sans-serif;max-width:540px;margin:0 auto;padding:24px;color:#0D1B36">
 <div style="background:#13295B;border-radius:16px 16px 0 0;padding:20px 24px;color:#fff">
  <div style="font-size:22px;font-weight:bold">JusticiaCV</div>
  <div style="font-size:14px;color:#cdd6eb">Bolsa de interinos de Justicia · Comunitat Valenciana</div>
 </div>
 <div style="background:#fff;border-radius:0 0 16px 16px;padding:24px">
  <p style="font-size:16px;margin:0 0 10px">{html.escape(hola)}</p>
  <p style="font-size:16px;line-height:1.5;margin:0 0 18px">Para sacarle todo el partido a JusticiaCV te {'falta' if len(faltan) == 1 else 'faltan'} <b>{'un paso' if len(faltan) == 1 else f'{len(faltan)} pasos'}</b>. Es un momento:</p>
  {''.join(bloques)}
  <p style="font-size:14px;color:#5A6985;line-height:1.5;margin:10px 0 0;text-align:center">Es gratis durante todo 2026. ¡Mucha suerte en la bolsa! 🍀</p>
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
    filas = api('recordatorio_para_correo', {'p_solo_admin': prueba, 'p_reenviar': prueba or os.environ.get('JCV_REENVIAR') == '1'}) or []
    print(f'Cuentas a las que les falta algo{" (prueba: solo administradores)" if prueba else ""}: {len(filas)}'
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
                faltan = [k for k in ('nombre', 'avisos', 'telegram') if f.get('falta_' + k)]
                s.send_message(correo(f['email'], nombre_pila(f.get('nombre')), faltan, f.get('token')))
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
                    api('recordatorio_marcar', {'p_users': hechos})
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
