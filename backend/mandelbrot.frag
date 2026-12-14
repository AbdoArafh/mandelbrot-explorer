#version 400
uniform dvec2 origin;
uniform double span;
uniform int iterations;
uniform int palette;
out vec4 color;
void main() {
    dvec2 c = origin + dvec2(gl_FragCoord.x, -gl_FragCoord.y) * (span / 256.0);
    double q = (c.x - 0.25) * (c.x - 0.25) + c.y*c.y;
    if (q * (q + c.x - 0.25) <= 0.25*c.y*c.y || (c.x+1.0)*(c.x+1.0)+c.y*c.y <= 0.0625) {
        color = vec4(0.012, 0.018, 0.027, 1.0);
        return;
    }
    dvec2 z = dvec2(0.0);
    int i = 0;
    for (; i < iterations; i++) {
        z = dvec2(z.x*z.x-z.y*z.y, 2.0*z.x*z.y) + c;
        if (dot(z,z) > 256.0) break;
    }
    if (i == iterations) { color = vec4(0.012, 0.018, 0.027, 1.0); return; }
    float smoothIteration = float(i) + 1.0 - log2(log2(float(dot(z,z))) * 0.5);
    float t = smoothIteration * 0.025;
    vec3 phase = palette == 0 ? vec3(0.64,0.40,0.18) : (palette == 1 ? vec3(0.0,0.12,0.28) : vec3(0.15,0.22,0.40));
    color = vec4(0.5 + 0.5*cos(6.2831853*(t+phase)), 1.0);
}
