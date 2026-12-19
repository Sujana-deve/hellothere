import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


def set_owners(apps, schema_editor):
    Room = apps.get_model("chat", "Room")
    Membership = apps.get_model("chat", "Membership")
    for room in Room.objects.all():
        first = Membership.objects.filter(room=room).order_by("joined_at", "id").first()
        if first:
            room.owner_id = first.user_id
            room.save(update_fields=["owner"])


class Migration(migrations.Migration):
    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("chat", "0002_room_invite_code"),
    ]

    operations = [
        migrations.AddField(
            model_name="room",
            name="owner",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="owned_rooms",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.RunPython(set_owners, migrations.RunPython.noop),
    ]