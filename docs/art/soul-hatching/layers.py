import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cracks import *
build_egg(); build_altar(); build_hall(); build_cracks(); sc = studio(96, transparent=False)
THINGS = [o for c in PARTS.values() for o in c.objects if o.type != 'LIGHT']; LAMPS = [o for o in bpy.data.objects if o.type == 'LIGHT']
part = lambda name: lambda o: o.name in PARTS[name].objects
room = lambda o: part('altar')(o) or part('hall')(o)
bare = lambda o: part('egg')(o) and not o.name.startswith(('seal', 'band'))
def show(seen, hold=lambda o: False):
    for o in THINGS: o.hide_render = not (seen(o) or hold(o)); o.is_holdout = hold(o)
show(room); shoot('room'); sc.render.film_transparent = True
show(lambda o: o.name.startswith(('petA_f', 'petB_f'))); shoot('petals')
show(bare); shoot('egg')
show(lambda o: o.name.startswith('seal')); shoot('seal')
show(lambda o: o.name.startswith('band'), bare); shoot('band')
apart(.2); show(bare); shoot('egg-open')
sc.cycles.samples = 48; core = orb('core', CORE, (.86, .86, 1.12), mat('light')); THINGS.append(core)
show(lambda o: o == core, bare); shoot('egg-open-light'); apart(0)
for stage in range(1, 6): show(lambda o: o.name.startswith('crack') and int(o.name[5]) <= stage, bare); shoot(f'crack-{stage}')
for o in LAMPS: o.hide_render = True
sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0
for name, power in (('paper', 0), ('ember', 0), ('sky', 0), ('light', 5)):
    for x in bpy.data.materials[name].node_tree.nodes:
        if 'Emission Strength' in x.inputs: x.inputs['Emission Strength'].default_value = power
        elif x.type == 'EMISSION': x.inputs[1].default_value = power
show(lambda o: room(o) or o == core); core.visible_camera = False; sc.render.film_transparent = False; shoot('room-light')
