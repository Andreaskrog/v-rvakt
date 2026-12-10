UPDATE dispatch_workspace
SET state=json_set(state,'$.settings.autoDispatch',json('false')), version=version+1
WHERE id='main' AND json_valid(state) AND json_extract(state,'$.settings.autoDispatch')=1;
