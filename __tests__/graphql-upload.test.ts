import { describe, it } from 'bun:test';
import { deepStrictEqual, doesNotThrow, ok, strictEqual, throws } from 'node:assert';
import { createServer } from 'node:http';
import { text } from 'node:stream/consumers';
import { GraphQLNonNull, GraphQLObjectType, GraphQLSchema, GraphQLString, graphql, parseValue } from 'graphql';
import { type FileUpload, type GraphQLOperation, GraphQLUpload, processRequest, Upload } from '../src';
import { listen } from './utils/listen';

describe('GraphQLUpload', () => {
  it('`GraphQLUpload` scalar `parseValue` with a valid value.', () => {
    doesNotThrow(() => {
      GraphQLUpload.parseValue(new Upload());
    });
  });

  it('`GraphQLUpload` scalar `parseValue` with an invalid value.', () => {
    throws(
      () => {
        GraphQLUpload.parseValue(true);
      },
      {
        name: 'GraphQLError',
        message: 'Upload value invalid. Expected Upload instance.',
      }
    );
  });

  it('`GraphQLUpload` scalar `parseLiteral`.', () => {
    throws(
      () => {
        // The dummy value is irrelevant. graphql 17 types require the `variables` argument that 16 left optional.
        GraphQLUpload.parseLiteral(parseValue('""'), undefined);
      },
      {
        name: 'GraphQLError',
        message: 'Upload literal unsupported. Uploads can only be passed as variables.',
      }
    );
  });

  it('`GraphQLUpload` scalar `serialize`.', () => {
    throws(
      () => {
        // The dummy value is irrelevant.
        GraphQLUpload.serialize('');
      },
      {
        name: 'GraphQLError',
        message: 'Upload serialization unsupported. Uploads cannot be serialized.',
      }
    );
  });
});

// Runs the scalar through graphql's own validation and execution, so CI catches a graphql major (16, 17) that
// stops calling the scalar hooks the way the unit tests above call them.
describe('GraphQLUpload in an executed schema', () => {
  const schema = new GraphQLSchema({
    query: new GraphQLObjectType({
      name: 'Query',
      fields: { upload: { type: GraphQLUpload, resolve: () => 'not an upload' } },
    }),
    mutation: new GraphQLObjectType({
      name: 'Mutation',
      fields: {
        uploadFile: {
          type: GraphQLString,
          args: { file: { type: new GraphQLNonNull(GraphQLUpload) } },
          resolve: async (_root, args: { file: Promise<FileUpload> }) => {
            const { filename, createReadStream } = await args.file;
            return `${filename}:${await text(createReadStream())}`;
          },
        },
      },
    }),
  });

  it('executes a mutation with the file from a processed multipart request.', async () => {
    let serverError: unknown;
    let result: unknown;

    const server = createServer(async (request, response) => {
      try {
        const { query, variables } = await processRequest<GraphQLOperation>(request, response);
        result = await graphql({ schema, source: query, variableValues: variables });
      } catch (error) {
        serverError = error;
      } finally {
        response.end();
      }
    });

    const { port, close } = await listen(server);

    try {
      const body = new FormData();

      body.append(
        'operations',
        JSON.stringify({ query: 'mutation ($file: Upload!) { uploadFile(file: $file) }', variables: { file: null } })
      );
      body.append('map', JSON.stringify({ 1: ['variables.file'] }));
      body.append('1', new File(['a'], 'a.txt', { type: 'text/plain' }));

      await fetch(`http://localhost:${port}`, { method: 'POST', body });

      if (serverError) throw serverError;
      deepStrictEqual(JSON.parse(JSON.stringify(result)), { data: { uploadFile: 'a.txt:a' } });
    } finally {
      close();
    }
  });

  it('rejects an Upload literal during validation.', async () => {
    const { errors } = await graphql({ schema, source: 'mutation { uploadFile(file: "a") }' });

    deepStrictEqual(
      errors?.map(({ message, extensions }) => ({ message, extensions })),
      [
        {
          message: 'Upload literal unsupported. Uploads can only be passed as variables.',
          extensions: { code: 'UPLOAD_LITERAL_UNSUPPORTED' },
        },
      ]
    );
  });

  it('rejects a variable that is not an Upload.', async () => {
    const { errors } = await graphql({
      schema,
      source: 'mutation ($file: Upload!) { uploadFile(file: $file) }',
      variableValues: { file: 'a' },
    });

    deepStrictEqual(
      errors?.map(({ extensions }) => extensions),
      [{ code: 'INVALID_UPLOAD_VALUE' }]
    );
    // graphql words the variable prefix differently per major; the scalar's own message must follow it.
    ok(errors?.[0]?.message.endsWith('Upload value invalid. Expected Upload instance.'));
  });

  it('rejects serializing an Upload in a response.', async () => {
    const { data, errors } = await graphql({ schema, source: '{ upload }' });

    strictEqual(data?.upload, null);
    deepStrictEqual(
      errors?.map(({ message, path, extensions }) => ({ message, path, extensions })),
      [
        {
          message: 'Upload serialization unsupported. Uploads cannot be serialized.',
          path: ['upload'],
          extensions: { code: 'UPLOAD_SERIALIZATION_UNSUPPORTED' },
        },
      ]
    );
  });
});
