-- Los ejercicios se miden solo de 4 formas. Lo que tenía lastre pasa a «repeticiones con peso»; lo de distancia, a duración.
-- Pegar entero en Supabase > SQL Editor y pulsar Run. Se puede repetir.
update public.ejercicios set tipo = 'repeticiones_peso' where tipo in ('peso_corporal_lastre', 'peso_distancia');
update public.ejercicios set tipo = 'duracion' where tipo = 'distancia_duracion';
