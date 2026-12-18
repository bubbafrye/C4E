import os
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText


def send_digest(config, subject, text, html):
    email_cfg = config["email"]
    if not email_cfg.get("enabled"):
        return False, "Email sending is disabled."

    host = os.environ.get("C4E_SMTP_HOST")
    port = int(os.environ.get("C4E_SMTP_PORT", "587"))
    user = os.environ.get("C4E_SMTP_USER")
    password = os.environ.get("C4E_SMTP_PASSWORD")
    from_addr = os.environ.get("C4E_SMTP_FROM", user)
    if not all([host, user, password, from_addr]):
        return False, "SMTP environment variables are not set."

    message = MIMEMultipart("alternative")
    message["Subject"] = subject
    message["From"] = "%s <%s>" % (email_cfg.get("from_name") or "C4E Search", from_addr)
    message["To"] = ", ".join(email_cfg["recipients"])
    message.attach(MIMEText(text, "plain"))
    message.attach(MIMEText(html, "html"))

    with smtplib.SMTP(host, port, timeout=30) as smtp:
        smtp.starttls()
        smtp.login(user, password)
        smtp.sendmail(from_addr, email_cfg["recipients"], message.as_string())
    return True, "Sent to %s" % ", ".join(email_cfg["recipients"])
